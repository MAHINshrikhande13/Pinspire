/**
 * ============================================================================
 * Pinspire — Singly Linked List for Pin Boards (ds/LinkedList.js)
 * ============================================================================
 * Each user board is represented in memory as a Singly Linked List of Nodes:
 *   Node { pinId, data, next }
 *
 * Maintains `head`, `tail`, and `length` pointers so head/tail insertions and
 * size() run in O(1) time. Reordering pins on a board relinks nodes directly
 * and syncs `position` values back to MySQL `board_pins`.
 * ============================================================================
 */

class Node {
  /**
   * @param {number|string} pinId
   * @param {any} [data=null] Optional pin metadata cached on the node
   */
  constructor(pinId, data = null) {
    this.pinId = pinId;
    this.data = data;
    this.next = null;
  }
}

class LinkedList {
  constructor() {
    /** @type {Node|null} */
    this.head = null;
    /** @type {Node|null} */
    this.tail = null;
    this.length = 0;
  }

  /**
   * Returns the number of nodes in the linked list.
   * Time Complexity: O(1)
   * @returns {number}
   */
  size() {
    return this.length;
  }

  /**
   * Inserts a new pin node at the head (position 0).
   * Time Complexity: O(1)
   * @param {number|string} pinId
   * @param {any} [data=null]
   * @returns {Node}
   */
  insertAtHead(pinId, data = null) {
    const newNode = new Node(pinId, data);
    if (!this.head) {
      this.head = newNode;
      this.tail = newNode;
    } else {
      newNode.next = this.head;
      this.head = newNode;
    }
    this.length++;
    return newNode;
  }

  /**
   * Appends a new pin node at the tail (end of board).
   * Time Complexity: O(1) (uses tail pointer)
   * @param {number|string} pinId
   * @param {any} [data=null]
   * @returns {Node}
   */
  insertAtTail(pinId, data = null) {
    const newNode = new Node(pinId, data);
    if (!this.head) {
      this.head = newNode;
      this.tail = newNode;
    } else {
      this.tail.next = newNode;
      this.tail = newNode;
    }
    this.length++;
    return newNode;
  }

  /**
   * Inserts a pin node at a 0-based `position` (clamped to [0, length]).
   * Time Complexity: O(n) worst case (O(1) if position === 0 or position >= length)
   * @param {number|string} pinId
   * @param {number} position
   * @param {any} [data=null]
   * @returns {Node}
   */
  insertAtPosition(pinId, position, data = null) {
    const pos = Math.max(0, Math.min(position, this.length));

    if (pos === 0) {
      return this.insertAtHead(pinId, data);
    }
    if (pos === this.length) {
      return this.insertAtTail(pinId, data);
    }

    const newNode = new Node(pinId, data);
    let prev = this.head;
    for (let i = 0; i < pos - 1; i++) {
      prev = prev.next;
    }

    newNode.next = prev.next;
    prev.next = newNode;
    this.length++;
    return newNode;
  }

  /**
   * Deletes the first node matching `pinId` by unlinking it from the list.
   * Time Complexity: O(n) worst case (O(1) if at head)
   * @param {number|string} pinId
   * @returns {boolean} true if found and deleted, false otherwise
   */
  deleteByPinId(pinId) {
    if (!this.head) return false;

    if (this.head.pinId === pinId) {
      this.head = this.head.next;
      this.length--;
      if (this.length === 0) {
        this.tail = null;
      }
      return true;
    }

    let prev = this.head;
    let curr = this.head.next;

    while (curr) {
      if (curr.pinId === pinId) {
        prev.next = curr.next;
        if (curr === this.tail) {
          this.tail = prev;
        }
        curr.next = null;
        this.length--;
        return true;
      }
      prev = curr;
      curr = curr.next;
    }

    return false;
  }

  /**
   * Searches for `pinId` in the list and returns its 0-based position (or -1 if not found).
   * Time Complexity: O(n)
   * @param {number|string} pinId
   * @returns {number}
   */
  search(pinId) {
    let curr = this.head;
    let index = 0;
    while (curr) {
      if (curr.pinId === pinId) {
        return index;
      }
      curr = curr.next;
      index++;
    }
    return -1;
  }

  /**
   * Finds and returns the Node for `pinId` (or null if absent).
   * Time Complexity: O(n)
   * @param {number|string} pinId
   * @returns {Node|null}
   */
  getNode(pinId) {
    let curr = this.head;
    while (curr) {
      if (curr.pinId === pinId) return curr;
      curr = curr.next;
    }
    return null;
  }

  /**
   * Moves an existing pin node to `newPosition` by unlinking and relinking pointers.
   * Time Complexity: O(n)
   * @param {number|string} pinId
   * @param {number} newPosition
   * @returns {boolean}
   */
  movePin(pinId, newPosition) {
    if (this.length <= 1) return false;

    const currentIndex = this.search(pinId);
    if (currentIndex === -1) return false;

    const targetIndex = Math.max(0, Math.min(newPosition, this.length - 1));
    if (currentIndex === targetIndex) return true;

    const existingNode = this.getNode(pinId);
    const savedData = existingNode ? existingNode.data : null;

    this.deleteByPinId(pinId);
    this.insertAtPosition(pinId, targetIndex, savedData);
    return true;
  }

  /**
   * Traverses the linked list from head to tail and returns an ordered array of pinIds.
   * Time Complexity: O(n)
   * @returns {Array<number|string>}
   */
  traverse() {
    const result = [];
    let curr = this.head;
    while (curr) {
      result.push(curr.pinId);
      curr = curr.next;
    }
    return result;
  }

  /**
   * Traverses the list and returns nodes with their 0-based position and cached data
   * (used by Board UI and DS Lab visualizer).
   * Time Complexity: O(n)
   * @returns {Array<{ pinId: number|string, position: number, data: any }>}
   */
  traverseNodes() {
    const nodes = [];
    let curr = this.head;
    let position = 0;
    while (curr) {
      nodes.push({
        pinId: curr.pinId,
        position,
        data: curr.data,
      });
      curr = curr.next;
      position++;
    }
    return nodes;
  }

  /**
   * Reverses the singly linked list in-place by flipping node pointers.
   * Time Complexity: O(n)
   * Space Complexity: O(1)
   */
  reverse() {
    if (!this.head || !this.head.next) return;

    this.tail = this.head;
    let prev = null;
    let curr = this.head;

    while (curr) {
      const nextTemp = curr.next;
      curr.next = prev;
      prev = curr;
      curr = nextTemp;
    }

    this.head = prev;
  }

  /**
   * Removes all nodes from the list.
   * Time Complexity: O(1)
   */
  clear() {
    this.head = null;
    this.tail = null;
    this.length = 0;
  }
}

module.exports = { LinkedList, Node };
