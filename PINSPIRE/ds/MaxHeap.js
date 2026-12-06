/**
 * ============================================================================
 * Pinspire — Array-Based Max-Heap / Priority Queue (ds/MaxHeap.js)
 * ============================================================================
 * Binary Max-Heap stored in a contiguous array where for any node at index `i`:
 *   - Parent index:      Math.floor((i - 1) / 2)
 *   - Left child index:  2 * i + 1
 *   - Right child index: 2 * i + 2
 *
 * Used by Pinspire's Home Feed to rank candidate pins by priority score:
 *   score = w1*saves + w2*likes + w3*freshness + w4*followedOwnerBoost
 * ============================================================================
 */

class MaxHeap {
  /**
   * @param {(item: any) => number} [scoreFn] Extracts numeric priority from an item.
   */
  constructor(scoreFn = (item) => (typeof item === 'number' ? item : item.score)) {
    this.heap = [];
    this.scoreFn = scoreFn;
  }

  /**
   * Returns the number of elements in the heap.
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
   * Returns the maximum-priority element without removing it.
   * Time Complexity: O(1)
   * @returns {any|null}
   */
  peek() {
    return this.heap.length > 0 ? this.heap[0] : null;
  }

  /**
   * Inserts a new item into the heap and restores the max-heap property.
   * Time Complexity: O(log n)
   * Space Complexity: O(1) amortized
   * @param {any} item
   */
  insert(item) {
    this.heap.push(item);
    this.heapifyUp(this.heap.length - 1);
  }

  /**
   * Removes and returns the maximum-priority element from the root.
   * Moves the last element to root and sifts down.
   * Time Complexity: O(log n)
   * Space Complexity: O(1)
   * @returns {any|null}
   */
  extractMax() {
    if (this.heap.length === 0) return null;
    if (this.heap.length === 1) return this.heap.pop();

    const maxItem = this.heap[0];
    this.heap[0] = this.heap.pop();
    this.heapifyDown(0);
    return maxItem;
  }

  /**
   * Restores max-heap invariant moving upward from `index` to root.
   * Time Complexity: O(log n) (at most height of binary heap = floor(log2 n))
   * @param {number} index
   */
  heapifyUp(index) {
    let current = index;
    while (current > 0) {
      const parent = Math.floor((current - 1) / 2);
      if (this.scoreFn(this.heap[current]) <= this.scoreFn(this.heap[parent])) {
        break;
      }
      this._swap(current, parent);
      current = parent;
    }
  }

  /**
   * Restores max-heap invariant moving downward from `index` toward leaves.
   * Time Complexity: O(log n)
   * @param {number} index
   */
  heapifyDown(index) {
    const length = this.heap.length;
    let current = index;

    while (true) {
      const left = 2 * current + 1;
      const right = 2 * current + 2;
      let largest = current;

      if (left < length && this.scoreFn(this.heap[left]) > this.scoreFn(this.heap[largest])) {
        largest = left;
      }
      if (right < length && this.scoreFn(this.heap[right]) > this.scoreFn(this.heap[largest])) {
        largest = right;
      }

      if (largest === current) {
        break;
      }

      this._swap(current, largest);
      current = largest;
    }
  }

  /**
   * Builds a valid max-heap in-place from an array using Floyd's bottom-up algorithm.
   * Time Complexity: O(n)
   * @param {Array<any>} items
   */
  buildHeap(items) {
    this.heap = items.slice();
    for (let i = Math.floor(this.heap.length / 2) - 1; i >= 0; i--) {
      this.heapifyDown(i);
    }
  }

  /**
   * Extracts up to `k` highest-scoring elements in descending priority order.
   * Time Complexity: O(k log n)
   * @param {number} k
   * @returns {Array<any>}
   */
  extractTopK(k) {
    const result = [];
    const count = Math.min(k, this.heap.length);
    for (let i = 0; i < count; i++) {
      result.push(this.extractMax());
    }
    return result;
  }

  /**
   * Returns a shallow copy of the internal heap array (level-order tree representation)
   * without mutating the heap (used by DS Lab tree visualizer).
   * Time Complexity: O(n)
   * @returns {Array<any>}
   */
  toArray() {
    return this.heap.slice();
  }

  /**
   * Empties the heap.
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
