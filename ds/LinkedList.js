/**
 * Singly Linked List Node representing a saved pin inside a Board.
 */
class ListNode {
  /**
   * Time Complexity: O(1)
   * @param {number|string} pinId
   */
  constructor(pinId) {
    this.pinId = pinId;
    this.next = null;
  }
}

/**
 * Manual Singly Linked List Implementation
 * Used in PINSPIRE so each Board maintains an ordered list of saved pins.
 */
class LinkedList {
  /**
   * Initializes an empty LinkedList.
   * Time Complexity: O(1)
   */
  constructor() {
    this.head = null;
    this.length = 0;
  }

  /**
   * Returns the number of nodes in the list.
   * Time Complexity: O(1)
   * @returns {number}
   */
  size() {
    return this.length;
  }

  /**
   * Inserts a new pinId at the beginning (head) of the list.
   * Time Complexity: O(1)
   * @param {number|string} pinId
   */
  insertAtHead(pinId) {
    const newNode = new ListNode(pinId);
    newNode.next = this.head;
    this.head = newNode;
    this.length += 1;
  }

  /**
   * Inserts a new pinId at the end (tail) of the list.
   * Time Complexity: O(n)
   * @param {number|string} pinId
   */
  insertAtTail(pinId) {
    const newNode = new ListNode(pinId);
    if (!this.head) {
      this.head = newNode;
      this.length += 1;
      return;
    }

    let current = this.head;
    while (current.next !== null) {
      current = current.next;
    }
    current.next = newNode;
    this.length += 1;
  }

  /**
   * Inserts a new pinId at a 0-based position in the list.
   * Time Complexity: O(n)
   * @param {number|string} pinId
   * @param {number} position
   * @returns {boolean} True if inserted, false if position is out of bounds.
   */
  insertAtPosition(pinId, position) {
    if (position < 0 || position > this.length) {
      return false;
    }
    if (position === 0) {
      this.insertAtHead(pinId);
      return true;
    }
    if (position === this.length) {
      this.insertAtTail(pinId);
      return true;
    }

    const newNode = new ListNode(pinId);
    let current = this.head;
    for (let i = 0; i < position - 1; i += 1) {
      current = current.next;
    }

    newNode.next = current.next;
    current.next = newNode;
    this.length += 1;
    return true;
  }

  /**
   * Unlinks and removes the first node matching pinId.
   * Time Complexity: O(n)
   * @param {number|string} pinId
   * @returns {boolean} True if found and deleted, false otherwise.
   */
  deleteByPinId(pinId) {
    if (!this.head) return false;

    if (this.head.pinId === pinId) {
      this.head = this.head.next;
      this.length -= 1;
      return true;
    }

    let current = this.head;
    while (current.next !== null) {
      if (current.next.pinId === pinId) {
        current.next = current.next.next;
        this.length -= 1;
        return true;
      }
      current = current.next;
    }

    return false;
  }

  /**
   * Searches for a pinId and returns its 0-based index, or -1 if not found.
   * Time Complexity: O(n)
   * @param {number|string} pinId
   * @returns {number}
   */
  search(pinId) {
    let current = this.head;
    let index = 0;

    while (current !== null) {
      if (current.pinId === pinId) {
        return index;
      }
      current = current.next;
      index += 1;
    }

    return -1;
  }

  /**
   * Traverses the list from head to tail and returns an array of pinIds.
   * Time Complexity: O(n)
   * @returns {Array<number|string>}
   */
  traverse() {
    const result = [];
    let current = this.head;
    while (current !== null) {
      result.push(current.pinId);
      current = current.next;
    }
    return result;
  }

  /**
   * Reverses the linked list in-place by re-pointing each node's next reference.
   * Time Complexity: O(n)
   */
  reverse() {
    let prev = null;
    let current = this.head;

    while (current !== null) {
      const nextNode = current.next;
      current.next = prev;
      prev = current;
      current = nextNode;
    }

    this.head = prev;
  }

  /**
   * Moves an existing pinId to a new 0-based position by unlinking and re-linking its node.
   * Time Complexity: O(n)
   * @param {number|string} pinId
   * @param {number} newPosition
   * @returns {boolean}
   */
  moveToPosition(pinId, newPosition) {
    if (newPosition < 0 || newPosition >= this.length) {
      return false;
    }
    const deleted = this.deleteByPinId(pinId);
    if (!deleted) return false;
    return this.insertAtPosition(pinId, newPosition);
  }
}

module.exports = {
  LinkedList,
  ListNode
};
