/** A binary max-heap ordered by `key`. */
export class MaxHeap<T extends { key: number }> {
  readonly #items: T[] = [];

  get size(): number {
    return this.#items.length;
  }

  peek(): T | undefined {
    return this.#items[0];
  }

  push(item: T): void {
    const items = this.#items;
    items.push(item);
    let index = items.length - 1;
    while (index > 0) {
      const parent = Math.floor((index - 1) / 2);
      const parentItem = items[parent];
      if (parentItem === undefined || parentItem.key >= item.key) {
        break;
      }
      items[index] = parentItem;
      index = parent;
    }
    items[index] = item;
  }

  pop(): T | undefined {
    const items = this.#items;
    const [top] = items;
    const last = items.pop();
    if (top === undefined || last === undefined || items.length === 0) {
      return top;
    }
    let index = 0;
    for (;;) {
      const left = index * 2 + 1;
      const right = left + 1;
      let largest = index;
      let largestKey = last.key;
      const leftItem = items[left];
      if (leftItem !== undefined && leftItem.key > largestKey) {
        largest = left;
        largestKey = leftItem.key;
      }
      const rightItem = items[right];
      if (rightItem !== undefined && rightItem.key > largestKey) {
        largest = right;
      }
      if (largest === index) {
        break;
      }
      const child = items[largest];
      if (child === undefined) {
        break;
      }
      items[index] = child;
      index = largest;
    }
    items[index] = last;
    return top;
  }
}
