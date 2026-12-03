/**
 * Manual Array-Based MaxHeap Implementation
 * Used in PINSPIRE for ranking the Home Feed by priority score.
 *
 * Heap index relationships (0-based):
 * - Parent of i:      Math.floor((i - 1) / 2)
 * - Left child of i:  2 * i + 1
 * - Right child of i: 2 * i + 2
 */
class MaxHeap {
  /**
   * Initializes an empty MaxHeap.
   * Time Complexity: O(1)
   * @param {function(*): number} [scoreFn] - Optional selector returning numeric priority score.
   */
  constructor(scoreFn = (item) => (typeof item === 'number' ? item : item.score)) {
    this.heap = [];
    this.scoreFn = scoreFn;
  }

  /**
   * Returns the number of elements currently in the heap.
   * Time Complexity: O(1)
   * @returns {number}
   */
  size() {
    return this.heap.length;
  }

  /**
   * Checks whether the heap is empty.
   * Time Complexity: O(1)
   * @returns {boolean}
   */
  isEmpty() {
    return this.heap.length === 0;
  }

  /**
   * Returns the maximum element (root) without removing it.
   * Time Complexity: O(1)
   * @returns {*|null}
   */
  peek() {
    if (this.heap.length === 0) return null;
    return this.heap[0];
  }

  /**
   * Inserts a new item into the heap and restores the MaxHeap property.
   * Time Complexity: O(log n)
   * @param {*} item
   */
  insert(item) {
    this.heap.push(item);
    this.heapifyUp(this.heap.length - 1);
  }

  /**
   * Removes and returns the maximum element (root) and restores the MaxHeap property.
   * Time Complexity: O(log n)
   * @returns {*|null}
   */
  extractMax() {
    if (this.heap.length === 0) return null;
    if (this.heap.length === 1) return this.heap.pop();

    const max = this.heap[0];
    this.heap[0] = this.heap.pop();
    this.heapifyDown(0);
    return max;
  }

  /**
   * Moves an element upward until the parent's score >= current element's score.
   * Time Complexity: O(log n)
   * @param {number} index
   */
  heapifyUp(index) {
    let currentIndex = index;
    while (currentIndex > 0) {
      const parentIndex = Math.floor((currentIndex - 1) / 2);
      if (this.scoreFn(this.heap[currentIndex]) > this.scoreFn(this.heap[parentIndex])) {
        this._swap(currentIndex, parentIndex);
        currentIndex = parentIndex;
      } else {
        break;
      }
    }
  }

  /**
   * Moves an element downward until both children have scores <= current element's score.
   * Time Complexity: O(log n)
   * @param {number} index
   */
  heapifyDown(index) {
    let currentIndex = index;
    const length = this.heap.length;

    while (true) {
      const leftIndex = 2 * currentIndex + 1;
      const rightIndex = 2 * currentIndex + 2;
      let largestIndex = currentIndex;

      if (
        leftIndex < length &&
        this.scoreFn(this.heap[leftIndex]) > this.scoreFn(this.heap[largestIndex])
      ) {
        largestIndex = leftIndex;
      }

      if (
        rightIndex < length &&
        this.scoreFn(this.heap[rightIndex]) > this.scoreFn(this.heap[largestIndex])
      ) {
        largestIndex = rightIndex;
      }

      if (largestIndex !== currentIndex) {
        this._swap(currentIndex, largestIndex);
        currentIndex = largestIndex;
      } else {
        break;
      }
    }
  }

  /**
   * Returns a shallow copy of the internal heap array (useful for DS Lab visualization).
   * Time Complexity: O(n)
   * @returns {Array}
   */
  toArray() {
    return this.heap.slice();
  }

  /**
   * Removes all elements from the heap.
   * Time Complexity: O(1)
   */
  clear() {
    this.heap = [];
  }

  /**
   * Swaps two elements in the heap array.
   * Time Complexity: O(1)
   * @private
   */
  _swap(i, j) {
    const temp = this.heap[i];
    this.heap[i] = this.heap[j];
    this.heap[j] = temp;
  }
}

module.exports = MaxHeap;
