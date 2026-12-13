/** For writes that must return their row: anything else means a programming error. */
export function firstRow<Row>(rows: Row[]): Row {
  const [row] = rows;

  if (!row) {
    throw new Error('The write returned no row');
  }

  return row;
}
