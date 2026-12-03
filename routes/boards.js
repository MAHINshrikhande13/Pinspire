const express = require('express');
const { pool } = require('../config/db');
const { requireAuth } = require('../middleware/auth');
const { boardLists, getOrCreateBoardList, indexBoardInTrie } = require('../services/dsSync');
const { LinkedList } = require('../ds/LinkedList');

const router = express.Router();

/**
 * Helper: persists the exact LinkedList order of a board into `board_pins.position`.
 */
async function syncPositionsToDb(connection, boardId, list) {
  const orderedPinIds = list.traverse();
  for (let pos = 0; pos < orderedPinIds.length; pos += 1) {
    await connection.query(
      'UPDATE board_pins SET position = ? WHERE board_id = ? AND pin_id = ?',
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

    const [boards] = await pool.query(
      `SELECT b.id, b.user_id, b.name, b.created_at,
              COUNT(bp.id) AS pin_count
       FROM boards b
       LEFT JOIN board_pins bp ON bp.board_id = b.id
       WHERE b.user_id = ?
       GROUP BY b.id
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
      const [result] = await pool.query(
        'INSERT INTO boards (user_id, name) VALUES (?, ?)',
        [req.user.id, name]
      );

      boardLists.set(result.insertId, new LinkedList());

      const [rows] = await pool.query(
        'SELECT id, user_id, name, created_at FROM boards WHERE id = ?',
        [result.insertId]
      );

      indexBoardInTrie(rows[0]);

      return res.status(201).json({
        message: 'Board created successfully.',
        board: { ...rows[0], pin_count: 0 }
      });
    } catch (dbErr) {
      if (dbErr.code === 'ER_DUP_ENTRY') {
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

    const [boardRows] = await pool.query(
      `SELECT b.id, b.user_id, b.name, b.created_at, u.username
       FROM boards b
       JOIN users u ON b.user_id = u.id
       WHERE b.id = ?`,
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
      const placeholders = orderedPinIds.map(() => '?').join(', ');
      const [pinRows] = await pool.query(
        `SELECT p.*, u.username
         FROM pins p
         JOIN users u ON p.user_id = u.id
         WHERE p.id IN (${placeholders})`,
        orderedPinIds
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
 * Saves a pin to a board (appends to the board's LinkedList & updates MySQL in a transaction).
 */
router.post('/:id/pins', requireAuth, async (req, res) => {
  const boardId = Number.parseInt(req.params.id, 10);
  const pinId = Number.parseInt(req.body.pinId, 10);

  if (!Number.isInteger(boardId) || boardId <= 0 || !Number.isInteger(pinId) || pinId <= 0) {
    return res.status(400).json({ error: 'Valid board ID and pin ID are required.' });
  }

  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();

    const [boardRows] = await connection.query('SELECT id, user_id FROM boards WHERE id = ?', [boardId]);
    if (boardRows.length === 0) {
      await connection.rollback();
      return res.status(404).json({ error: 'Board not found.' });
    }
    if (boardRows[0].user_id !== req.user.id) {
      await connection.rollback();
      return res.status(403).json({ error: 'You are not authorized to modify this board.' });
    }

    const [pinRows] = await connection.query('SELECT id FROM pins WHERE id = ?', [pinId]);
    if (pinRows.length === 0) {
      await connection.rollback();
      return res.status(404).json({ error: 'Pin not found.' });
    }

    const list = getOrCreateBoardList(boardId);
    if (list.search(pinId) !== -1) {
      await connection.rollback();
      return res.status(409).json({ error: 'Pin is already saved in this board.' });
    }

    const position = list.size();
    await connection.query(
      'INSERT INTO board_pins (board_id, pin_id, position) VALUES (?, ?, ?)',
      [boardId, pinId, position]
    );
    await connection.query('UPDATE pins SET saves_count = saves_count + 1 WHERE id = ?', [pinId]);

    await connection.commit();

    // Sync in-memory LinkedList only after DB commit succeeds
    list.insertAtTail(pinId);

    return res.status(201).json({
      message: 'Pin saved to board.',
      position,
      linkedListOrder: list.traverse()
    });
  } catch (err) {
    await connection.rollback();
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ error: 'Pin is already saved in this board.' });
    }
    console.error('Save pin to board error:', err);
    return res.status(500).json({ error: 'Unable to save pin to board.' });
  } finally {
    connection.release();
  }
});

/**
 * DELETE /api/boards/:id/pins/:pinId
 * Removes a saved pin from a board (unlinks from LinkedList and updates MySQL positions).
 */
router.delete('/:id/pins/:pinId', requireAuth, async (req, res) => {
  const boardId = Number.parseInt(req.params.id, 10);
  const pinId = Number.parseInt(req.params.pinId, 10);

  if (!Number.isInteger(boardId) || boardId <= 0 || !Number.isInteger(pinId) || pinId <= 0) {
    return res.status(400).json({ error: 'Valid board ID and pin ID are required.' });
  }

  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();

    const [boardRows] = await connection.query('SELECT id, user_id FROM boards WHERE id = ?', [boardId]);
    if (boardRows.length === 0) {
      await connection.rollback();
      return res.status(404).json({ error: 'Board not found.' });
    }
    if (boardRows[0].user_id !== req.user.id) {
      await connection.rollback();
      return res.status(403).json({ error: 'You are not authorized to modify this board.' });
    }

    const [delResult] = await connection.query(
      'DELETE FROM board_pins WHERE board_id = ? AND pin_id = ?',
      [boardId, pinId]
    );
    if (delResult.affectedRows === 0) {
      await connection.rollback();
      return res.status(404).json({ error: 'Pin is not in this board.' });
    }

    await connection.query(
      'UPDATE pins SET saves_count = GREATEST(saves_count - 1, 0) WHERE id = ?',
      [pinId]
    );

    const list = getOrCreateBoardList(boardId);
    const snapshot = list.traverse(); // keep backup in case DB fails
    list.deleteByPinId(pinId);

    try {
      await syncPositionsToDb(connection, boardId, list);
      await connection.commit();
    } catch (syncErr) {
      // Restore LinkedList state if DB update fails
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
    await connection.rollback();
    console.error('Remove pin from board error:', err);
    return res.status(500).json({ error: 'Unable to remove pin from board.' });
  } finally {
    connection.release();
  }
});

/**
 * PATCH /api/boards/:id/pins/reorder
 * Reorders a pin inside a board by changing LinkedList pointers and persisting positions.
 * Body: { pinId, direction: 'up' | 'down' }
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

  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();

    const [boardRows] = await connection.query('SELECT id, user_id FROM boards WHERE id = ?', [boardId]);
    if (boardRows.length === 0) {
      await connection.rollback();
      return res.status(404).json({ error: 'Board not found.' });
    }
    if (boardRows[0].user_id !== req.user.id) {
      await connection.rollback();
      return res.status(403).json({ error: 'You are not authorized to reorder this board.' });
    }

    const list = getOrCreateBoardList(boardId);
    const currentPos = list.search(pinId);
    if (currentPos === -1) {
      await connection.rollback();
      return res.status(404).json({ error: 'Pin not found in this board.' });
    }

    const targetPos = direction === 'up' ? currentPos - 1 : currentPos + 1;
    if (targetPos < 0 || targetPos >= list.size()) {
      await connection.rollback();
      return res.status(200).json({
        message: 'Pin is already at the boundary.',
        linkedListOrder: list.traverse()
      });
    }

    const snapshot = list.traverse();
    list.moveToPosition(pinId, targetPos);

    try {
      await syncPositionsToDb(connection, boardId, list);
      await connection.commit();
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
    await connection.rollback();
    console.error('Reorder board error:', err);
    return res.status(500).json({ error: 'Unable to reorder board pins.' });
  } finally {
    connection.release();
  }
});

module.exports = router;
