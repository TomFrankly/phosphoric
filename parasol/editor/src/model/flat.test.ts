/** The room a list label takes, in digits. */
import { expect, it } from 'vitest';
import { formatOrdinal, markerDigits } from './flat';

it('numbers take their digits, letters and romans a little less', () => {
	expect(['1', '10', '100', '1000', '100000', '1000000'].map(markerDigits)).toEqual([1, 2, 3, 4, 6, 6]);
	expect(['a', 'ab', 'iii', 'viii', 'xviii', 'xxxviii'].map(markerDigits)).toEqual([1, 2, 3, 3, 4, 6]);
	expect(markerDigits(formatOrdinal(8, 2))).toBe(3);
});
