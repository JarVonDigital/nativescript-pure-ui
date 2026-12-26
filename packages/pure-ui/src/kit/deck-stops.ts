// The size of a block; the swipe itself is in look/pull. No imports: it runs under Node in tests.

/** The size a block pulls against: its width sideways, or its height up to `tallest`. */
export const reach = (axis: 'x' | 'y', width: number, height: number, tallest = 500): number => (axis === 'x' ? width : Math.min(height, tallest));
