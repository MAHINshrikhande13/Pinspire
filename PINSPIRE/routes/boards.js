const express = require('express');
const { pool } = require('../config/db');
const { boardLists, searchTrie, getOrCreateBoardList } = require('../config/dsState');
const { LinkedList } = require('../ds/LinkedList');
const { authenticateToken, optionalAuth } = require('../middleware/auth');

const router = express.Router();

/**
 * Helper: Rewrites `position` in PostgreSQL `board_pins` to match the in-memory LinkedList order.
 */
async function syncBoardPositionsInDB(client, boardId, orderedPinIds) {
  for (let pos = 0; pos < orderedPinIds.length; pos++) {
    await client.query(
      'UPDATE board_pins SET position = $1 WHERE board_id = $2 AND pin_id = $3',
      [pos, boardId, orderedPinIds[pos]]
    );
  }
}

/**
 * Helper: Hydrates ordered pin IDs from a board's LinkedList into full pin rows.
 */
async function hydrateOrderedBoardPins(orderedPinIds, viewerId = null) {
  if (!orderedPinIds || orderedPinIds.length === 0) return [];

  const { rows } = await pool.query(
    `SELECT p.*, u.username, u.avatar
     FROM pins p
     JOIN users u ON u.id = p.user_id
     WHERE p.id = ANY($1::int[])`,
    [orderedPinIds]
  );

  let likedSet = new Set();
  if (viewerId) {
    const { rows: likeRows } = await pool.query('SELECT pin_id FROM likes WHERE user_id = $1', [
      viewerId,
    ]);
    likedSet = new Set(likeRows.map((r) => r.pin_id));
  }

  const byId = new Map(rows.map((r) => [r.id, r]));
  return orderedPinIds
    .map((pid, idx) => {
      const pin = byId.get(pid);
      if (!pin) return null;
      return {
        ...pin,
        position: idx,
        likedByViewer: likedSet.has(pin.id),
        isOwner: viewerId === pin.user_id,
      };
    })
    .filter(Boolean);
}

/**
 * Helper: Fetches boards for a user with LinkedList size and cover image.
 */
async function fetchUserBoardsWithMeta(userId, checkPinId = null) {
  const { rows: boards } = await pool.query(
    'SELECT id, user_id, name, created_at FROM boards WHERE user_id = $1 ORDER BY created_at DESC',
    [userId]
  );

  const enriched = [];
  for (const board of boards) {
    const list = getOrCreateBoardList(board.id);
    const orderedIds = list.traverse();
    let coverImage = null;

    if (orderedIds.length > 0) {
      const { rows: coverRows } = await pool.query(
        'SELECT image_path FROM pins WHERE id = $1 LIMIT 1',
        [orderedIds[0]]
      );
      if (coverRows.length > 0) {
        coverImage = coverRows[0].image_path;
      }
    }

    enriched.push({
      ...board,
      pinsCount: list.size(),
      coverImage,
      containsPin: checkPinId ? list.search(checkPinId) !== -1 : false,
    });
  }

  return enriched;
}

router.get('/mine', authenticateToken, async (req, res, next) => {
  try {
    const checkPinId = req.query.pinId ? Number(req.query.pinId) : null;
    const boards = await fetchUserBoardsWithMeta(
      req.user.id,
      Number.isInteger(checkPinId) && checkPinId > 0 ? checkPinId : null
    );
    res.json({ boards });
  } catch (err) {
    next(err);
  }
});

router.get('/user/:userId', async (req, res, next) => {
  try {
    const userId = Number(req.params.userId);
    if (!Number.isInteger(userId) || userId <= 0) {
      return res.status(400).json({ error: 'Invalid user ID.' });
    }
    const boards = await fetchUserBoardsWithMeta(userId);
    res.json({ boards });
  } catch (err) {
    next(err);
  }
});

router.post('/', authenticateToken, async (req, res, next) => {
  try {
    const name = typeof req.body.name === 'string' ? req.body.name.trim() : '';
    if (!name || name.length > 100) {
      return res.status(400).json({ error: 'Board name is required (max 100 characters).' });
    }

    const { rows: existing } = await pool.query(
      'SELECT id FROM boards WHERE user_id = $1 AND name = $2 LIMIT 1',
      [req.user.id, name]
    );
    if (existing.length > 0) {
      return res.status(409).json({ error: 'You already have a board with that name.' });
    }

    const { rows } = await pool.query(
      'INSERT INTO boards (user_id, name) VALUES ($1, $2) RETURNING *',
      [req.user.id, name]
    );

    const board = rows[0];
    boardLists.set(board.id, new LinkedList());
    searchTrie.insert(board.name, { type: 'board', id: board.id });

    res.status(201).json({
      message: 'Board created.',
      board: {
        ...board,
        pinsCount: 0,
        coverImage: null,
      },
    });
  } catch (err) {
    if (err.code === '23505') {
      return res.status(409).json({ error: 'You already have a board with that name.' });
    }
    next(err);
  }
});

router.get('/:id', optionalAuth, async (req, res, next) => {
  try {
    const boardId = Number(req.params.id);
    if (!Number.isInteger(boardId) || boardId <= 0) {
      return res.status(400).json({ error: 'Invalid board ID.' });
    }

    const { rows } = await pool.query(
      `SELECT b.id, b.user_id, b.name, b.created_at, u.username, u.avatar
       FROM boards b
       JOIN users u ON u.id = b.user_id
       WHERE b.id = $1 LIMIT 1`,
      [boardId]
    );

    if (rows.length === 0) {
      return res.status(404).json({ error: 'Board not found.' });
    }

    const board = rows[0];
    const list = getOrCreateBoardList(board.id);
    const orderedIds = list.traverse();
    const viewerId = req.user ? req.user.id : null;
    const pins = await hydrateOrderedBoardPins(orderedIds, viewerId);

    const linkedListNodes = orderedIds.map((pid, idx) => ({
      pinId: pid,
      position: idx,
      nextPinId: idx + 1 < orderedIds.length ? orderedIds[idx + 1] : null,
    }));

    res.json({
      board: {
        ...board,
        pinsCount: list.size(),
        isOwner: viewerId === board.user_id,
      },
      pins,
      linkedListNodes,
    });
  } catch (err) {
    next(err);
  }
});

router.post('/:id/save', authenticateToken, async (req, res, next) => {
  const client = await pool.connect();
  try {
    const boardId = Number(req.params.id);
    const pinId = Number(req.body.pinId);
    const insertMode = req.body.position === 'head' ? 'head' : 'tail';

    if (!Number.isInteger(boardId) || boardId <= 0 || !Number.isInteger(pinId) || pinId <= 0) {
      return res.status(400).json({ error: 'Valid board ID and pin ID are required.' });
    }

    const { rows: boardRows } = await client.query(
      'SELECT id, user_id, name FROM boards WHERE id = $1 LIMIT 1',
      [boardId]
    );
    const board = boardRows[0];
    if (!board) {
      return res.status(404).json({ error: 'Board not found.' });
    }
    if (board.user_id !== req.user.id) {
      return res.status(403).json({ error: 'You can only save pins to your own boards.' });
    }

    const { rows: pinRows } = await client.query('SELECT id FROM pins WHERE id = $1 LIMIT 1', [pinId]);
    if (pinRows.length === 0) {
      return res.status(404).json({ error: 'Pin not found.' });
    }

    const list = getOrCreateBoardList(boardId);
    if (list.search(pinId) !== -1) {
      return res.status(409).json({ error: 'Pin is already saved in this board.' });
    }

    await client.query('BEGIN');

    if (insertMode === 'head') {
      list.insertAtHead(pinId);
    } else {
      list.insertAtTail(pinId);
    }

    const newPos = list.search(pinId);
    await client.query(
      'INSERT INTO board_pins (board_id, pin_id, position) VALUES ($1, $2, $3)',
      [boardId, pinId, newPos]
    );

    if (insertMode === 'head') {
      await syncBoardPositionsInDB(client, boardId, list.traverse());
    }

    const { rows: updatedPinRows } = await client.query(
      'UPDATE pins SET saves_count = saves_count + 1 WHERE id = $1 RETURNING saves_count',
      [pinId]
    );

    await client.query('COMMIT');

    res.status(201).json({
      message: `Saved pin to "${board.name}" (${insertMode === 'head' ? 'Head' : 'Tail'}).`,
      boardId,
      pinId,
      position: newPos,
      saves_count: updatedPinRows[0].saves_count,
      order: list.traverse(),
    });
  } catch (err) {
    await client.query('ROLLBACK');
    if (err.code === '23505') {
      return res.status(409).json({ error: 'Pin is already saved in this board.' });
    }
    next(err);
  } finally {
    client.release();
  }
});

router.delete('/:id/pins/:pinId', authenticateToken, async (req, res, next) => {
  const client = await pool.connect();
  try {
    const boardId = Number(req.params.id);
    const pinId = Number(req.params.pinId);

    if (!Number.isInteger(boardId) || boardId <= 0 || !Number.isInteger(pinId) || pinId <= 0) {
      return res.status(400).json({ error: 'Valid board ID and pin ID are required.' });
    }

    const { rows: boardRows } = await client.query(
      'SELECT id, user_id FROM boards WHERE id = $1 LIMIT 1',
      [boardId]
    );
    const board = boardRows[0];
    if (!board) {
      return res.status(404).json({ error: 'Board not found.' });
    }
    if (board.user_id !== req.user.id) {
      return res.status(403).json({ error: 'You can only modify your own boards.' });
    }

    const list = getOrCreateBoardList(boardId);
    if (list.search(pinId) === -1) {
      return res.status(404).json({ error: 'Pin is not in this board.' });
    }

    await client.query('BEGIN');

    list.deleteByPinId(pinId);
    await client.query('DELETE FROM board_pins WHERE board_id = $1 AND pin_id = $2', [
      boardId,
      pinId,
    ]);
    await syncBoardPositionsInDB(client, boardId, list.traverse());
    await client.query(
      'UPDATE pins SET saves_count = GREATEST(saves_count - 1, 0) WHERE id = $1',
      [pinId]
    );

    await client.query('COMMIT');

    res.json({
      message: 'Pin removed from board.',
      order: list.traverse(),
    });
  } catch (err) {
    await client.query('ROLLBACK');
    next(err);
  } finally {
    client.release();
  }
});

router.put('/:id/reorder', authenticateToken, async (req, res, next) => {
  const client = await pool.connect();
  try {
    const boardId = Number(req.params.id);
    const { pinId, direction, newPosition } = req.body;

    if (!Number.isInteger(boardId) || boardId <= 0) {
      return res.status(400).json({ error: 'Invalid board ID.' });
    }

    const { rows: boardRows } = await client.query(
      'SELECT id, user_id FROM boards WHERE id = $1 LIMIT 1',
      [boardId]
    );
    const board = boardRows[0];
    if (!board) {
      return res.status(404).json({ error: 'Board not found.' });
    }
    if (board.user_id !== req.user.id) {
      return res.status(403).json({ error: 'You can only reorder your own boards.' });
    }

    const list = getOrCreateBoardList(boardId);

    if (direction === 'reverse') {
      list.reverse();
    } else {
      const targetPinId = Number(pinId);
      const currentIdx = list.search(targetPinId);
      if (currentIdx === -1) {
        return res.status(404).json({ error: 'Pin not found in board.' });
      }

      let targetIdx = currentIdx;
      if (direction === 'up') {
        targetIdx = Math.max(0, currentIdx - 1);
      } else if (direction === 'down') {
        targetIdx = Math.min(list.size() - 1, currentIdx + 1);
      } else if (Number.isInteger(Number(newPosition))) {
        targetIdx = Math.max(0, Math.min(list.size() - 1, Number(newPosition)));
      } else {
        return res.status(400).json({ error: 'Provide direction ("up", "down", "reverse") or newPosition.' });
      }

      list.movePin(targetPinId, targetIdx);
    }

    const orderedIds = list.traverse();

    await client.query('BEGIN');
    await syncBoardPositionsInDB(client, boardId, orderedIds);
    await client.query('COMMIT');

    const pins = await hydrateOrderedBoardPins(orderedIds, req.user.id);
    const linkedListNodes = orderedIds.map((pid, idx) => ({
      pinId: pid,
      position: idx,
      nextPinId: idx + 1 < orderedIds.length ? orderedIds[idx + 1] : null,
    }));

    res.json({
      message: 'Board order updated via LinkedList relinking.',
      pins,
      linkedListNodes,
    });
  } catch (err) {
    await client.query('ROLLBACK');
    next(err);
  } finally {
    client.release();
  }
});

router.delete('/:id', authenticateToken, async (req, res, next) => {
  const client = await pool.connect();
  try {
    const boardId = Number(req.params.id);
    if (!Number.isInteger(boardId) || boardId <= 0) {
      return res.status(400).json({ error: 'Invalid board ID.' });
    }

    const { rows: boardRows } = await client.query(
      'SELECT id, user_id, name FROM boards WHERE id = $1 LIMIT 1',
      [boardId]
    );
    const board = boardRows[0];
    if (!board) {
      return res.status(404).json({ error: 'Board not found.' });
    }
    if (board.user_id !== req.user.id) {
      return res.status(403).json({ error: 'You can only delete your own boards.' });
    }

    const list = getOrCreateBoardList(boardId);
    const pinIds = list.traverse();

    await client.query('BEGIN');
    if (pinIds.length > 0) {
      await client.query(
        'UPDATE pins SET saves_count = GREATEST(saves_count - 1, 0) WHERE id = ANY($1::int[])',
        [pinIds]
      );
    }
    await client.query('DELETE FROM boards WHERE id = $1', [boardId]);
    await client.query('COMMIT');

    boardLists.delete(boardId);
    searchTrie.delete(board.name, { type: 'board', id: boardId });
    res.json({ message: 'Board deleted.' });
  } catch (err) {
    await client.query('ROLLBACK');
    next(err);
  } finally {
    client.release();
  }
});

module.exports = router;
