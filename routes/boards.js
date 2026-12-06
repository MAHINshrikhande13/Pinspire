const express = require('express');
const { pool } = require('../config/db');
const { requireAuth } = require('../middleware/auth');
const { boardLists, getOrCreateBoardList, indexBoardInTrie } = require('../services/dsSync');
const { LinkedList } = require('../ds/LinkedList');

const router = express.Router();

/**
 * Helper: persists the exact LinkedList order of a board into `board_pins.position`.
 */
async function syncPositionsToDb(client, boardId, list) {
  const orderedPinIds = list.traverse();
  for (let pos = 0; pos < orderedPinIds.length; pos += 1) {
    await client.query(
      'UPDATE board_pins SET position = $1 WHERE board_id = $2 AND pin_id = $3',
      [pos, boardId, orderedPinIds[pos]]
    );
  }
}

/**
 * GET /api/boards?userId=...
 * Lists boards for a given user (defaults to current authenticated user).
 */
router.get('/', requireAuth, async (req, res) => {
  try {
    const targetUserId = req.query.userId
      ? Number.parseInt(req.query.userId, 10)
      : req.user.id;

    if (!Number.isInteger(targetUserId) || targetUserId <= 0) {
      return res.status(400).json({ error: 'Invalid user ID.' });
    }

    const { rows: boards } = await pool.query(
      `SELECT b.id, b.user_id, b.name, b.created_at,
              COUNT(bp.id)::int AS pin_count
       FROM boards b
       LEFT JOIN board_pins bp ON bp.board_id = b.id
       WHERE b.user_id = $1
       GROUP BY b.id, b.user_id, b.name, b.created_at
       ORDER BY b.created_at DESC`,
      [targetUserId]
    );

    return res.status(200).json({ boards });
  } catch (err) {
    console.error('List boards error:', err);
    return res.status(500).json({ error: 'Unable to load boards.' });
  }
});

/**
 * POST /api/boards
 * Creates a new board and initializes an empty LinkedList for it.
 */
router.post('/', requireAuth, async (req, res) => {
  try {
    const name = typeof req.body.name === 'string' ? req.body.name.trim() : '';
    if (!name || name.length > 100) {
      return res.status(400).json({ error: 'Board name is required (max 100 characters).' });
    }

    try {
      const { rows } = await pool.query(
        'INSERT INTO boards (user_id, name) VALUES ($1, $2) RETURNING id, user_id, name, created_at',
        [req.user.id, name]
      );

      const board = rows[0];
      boardLists.set(board.id, new LinkedList());
      indexBoardInTrie(board);

      return res.status(201).json({
        message: 'Board created successfully.',
        board: { ...board, pin_count: 0 }
      });
    } catch (dbErr) {
      if (dbErr.code === '23505') {
        return res.status(409).json({ error: 'You already have a board with this name.' });
      }
      throw dbErr;
    }
  } catch (err) {
    console.error('Create board error:', err);
    return res.status(500).json({ error: 'Unable to create board.' });
  }
});

/**
 * GET /api/boards/:id
 * Returns board details and its saved pins ordered by the board's LinkedList.
 */
router.get('/:id', requireAuth, async (req, res) => {
  try {
    const boardId = Number.parseInt(req.params.id, 10);
    if (!Number.isInteger(boardId) || boardId <= 0) {
      return res.status(400).json({ error: 'Invalid board ID.' });
    }

    const { rows: boardRows } = await pool.query(
      `SELECT b.id, b.user_id, b.name, b.created_at, u.username
       FROM boards b
       JOIN users u ON b.user_id = u.id
       WHERE b.id = $1`,
      [boardId]
    );

    if (boardRows.length === 0) {
      return res.status(404).json({ error: 'Board not found.' });
    }

    const board = boardRows[0];
    const list = getOrCreateBoardList(boardId);
    const orderedPinIds = list.traverse();

    let pins = [];
    if (orderedPinIds.length > 0) {
      const { rows: pinRows } = await pool.query(
        `SELECT p.*, u.username
         FROM pins p
         JOIN users u ON p.user_id = u.id
         WHERE p.id = ANY($1::int[])`,
        [orderedPinIds]
      );
      const pinMap = new Map(pinRows.map((p) => [p.id, p]));
      pins = orderedPinIds
        .filter((pid) => pinMap.has(pid))
        .map((pid, idx) => ({
          ...pinMap.get(pid),
          position: idx
        }));
    }

    return res.status(200).json({
      board,
      is_owner: board.user_id === req.user.id,
      pins,
      linkedListOrder: orderedPinIds,
      listSize: list.size()
    });
  } catch (err) {
    console.error('Get board error:', err);
    return res.status(500).json({ error: 'Unable to load board.' });
  }
});

/**
 * POST /api/boards/:id/pins
 * Saves a pin to a board (appends to the board's LinkedList & updates PostgreSQL in a transaction).
 */
router.post('/:id/pins', requireAuth, async (req, res) => {
  const boardId = Number.parseInt(req.params.id, 10);
  const pinId = Number.parseInt(req.body.pinId, 10);

  if (!Number.isInteger(boardId) || boardId <= 0 || !Number.isInteger(pinId) || pinId <= 0) {
    return res.status(400).json({ error: 'Valid board ID and pin ID are required.' });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const { rows: boardRows } = await client.query('SELECT id, user_id FROM boards WHERE id = $1', [boardId]);
    if (boardRows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Board not found.' });
    }
    if (boardRows[0].user_id !== req.user.id) {
      await client.query('ROLLBACK');
      return res.status(403).json({ error: 'You are not authorized to modify this board.' });
    }

    const { rows: pinRows } = await client.query('SELECT id FROM pins WHERE id = $1', [pinId]);
    if (pinRows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Pin not found.' });
    }

    const list = getOrCreateBoardList(boardId);
    if (list.search(pinId) !== -1) {
      await client.query('ROLLBACK');
      return res.status(409).json({ error: 'Pin is already saved in this board.' });
    }

    const position = list.size();
    await client.query(
      'INSERT INTO board_pins (board_id, pin_id, position) VALUES ($1, $2, $3)',
      [boardId, pinId, position]
    );
    await client.query('UPDATE pins SET saves_count = saves_count + 1 WHERE id = $1', [pinId]);

    await client.query('COMMIT');

    list.insertAtTail(pinId);

    return res.status(201).json({
      message: 'Pin saved to board.',
      position,
      linkedListOrder: list.traverse()
    });
  } catch (err) {
    await client.query('ROLLBACK');
    if (err.code === '23505') {
      return res.status(409).json({ error: 'Pin is already saved in this board.' });
    }
    console.error('Save pin to board error:', err);
    return res.status(500).json({ error: 'Unable to save pin to board.' });
  } finally {
    client.release();
  }
});

/**
 * DELETE /api/boards/:id/pins/:pinId
 * Removes a saved pin from a board (unlinks from LinkedList and updates PostgreSQL positions).
 */
router.delete('/:id/pins/:pinId', requireAuth, async (req, res) => {
  const boardId = Number.parseInt(req.params.id, 10);
  const pinId = Number.parseInt(req.params.pinId, 10);

  if (!Number.isInteger(boardId) || boardId <= 0 || !Number.isInteger(pinId) || pinId <= 0) {
    return res.status(400).json({ error: 'Valid board ID and pin ID are required.' });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const { rows: boardRows } = await client.query('SELECT id, user_id FROM boards WHERE id = $1', [boardId]);
    if (boardRows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Board not found.' });
    }
    if (boardRows[0].user_id !== req.user.id) {
      await client.query('ROLLBACK');
      return res.status(403).json({ error: 'You are not authorized to modify this board.' });
    }

    const delResult = await client.query(
      'DELETE FROM board_pins WHERE board_id = $1 AND pin_id = $2',
      [boardId, pinId]
    );
    if (delResult.rowCount === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Pin is not in this board.' });
    }

    await client.query(
      'UPDATE pins SET saves_count = GREATEST(saves_count - 1, 0) WHERE id = $1',
      [pinId]
    );

    const list = getOrCreateBoardList(boardId);
    const snapshot = list.traverse();
    list.deleteByPinId(pinId);

    try {
      await syncPositionsToDb(client, boardId, list);
      await client.query('COMMIT');
    } catch (syncErr) {
      const restored = new LinkedList();
      snapshot.forEach((id) => restored.insertAtTail(id));
      boardLists.set(boardId, restored);
      throw syncErr;
    }

    return res.status(200).json({
      message: 'Pin removed from board.',
      linkedListOrder: list.traverse()
    });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Remove pin from board error:', err);
    return res.status(500).json({ error: 'Unable to remove pin from board.' });
  } finally {
    client.release();
  }
});

/**
 * PATCH /api/boards/:id/pins/reorder
 * Reorders a pin inside a board by changing LinkedList pointers and persisting positions.
 */
router.patch('/:id/pins/reorder', requireAuth, async (req, res) => {
  const boardId = Number.parseInt(req.params.id, 10);
  const pinId = Number.parseInt(req.body.pinId, 10);
  const direction = req.body.direction;

  if (
    !Number.isInteger(boardId) ||
    boardId <= 0 ||
    !Number.isInteger(pinId) ||
    pinId <= 0 ||
    (direction !== 'up' && direction !== 'down')
  ) {
    return res.status(400).json({ error: 'Valid boardId, pinId, and direction (up/down) are required.' });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const { rows: boardRows } = await client.query('SELECT id, user_id FROM boards WHERE id = $1', [boardId]);
    if (boardRows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Board not found.' });
    }
    if (boardRows[0].user_id !== req.user.id) {
      await client.query('ROLLBACK');
      return res.status(403).json({ error: 'You are not authorized to reorder this board.' });
    }

    const list = getOrCreateBoardList(boardId);
    const currentPos = list.search(pinId);
    if (currentPos === -1) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Pin not found in this board.' });
    }

    const targetPos = direction === 'up' ? currentPos - 1 : currentPos + 1;
    if (targetPos < 0 || targetPos >= list.size()) {
      await client.query('ROLLBACK');
      return res.status(200).json({
        message: 'Pin is already at the boundary.',
        linkedListOrder: list.traverse()
      });
    }

    const snapshot = list.traverse();
    list.moveToPosition(pinId, targetPos);

    try {
      await syncPositionsToDb(client, boardId, list);
      await client.query('COMMIT');
    } catch (syncErr) {
      const restored = new LinkedList();
      snapshot.forEach((id) => restored.insertAtTail(id));
      boardLists.set(boardId, restored);
      throw syncErr;
    }

    return res.status(200).json({
      message: 'Board order updated via LinkedList pointers.',
      linkedListOrder: list.traverse()
    });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Reorder board error:', err);
    return res.status(500).json({ error: 'Unable to reorder board pins.' });
  } finally {
    client.release();
  }
});

module.exports = router;
