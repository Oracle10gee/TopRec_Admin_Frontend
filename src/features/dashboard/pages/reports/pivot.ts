export interface PivotRow {
    label: string;
    values: number[];
    total: number;
}

export interface Pivot {
    columns: string[];
    rows: PivotRow[];
    columnTotals: number[];
    total: number;
}

/** Turns flat groups into a table; repeated pairs are added up and missing ones are 0 */
export function pivot<T>(
    items: T[],
    rowOf: (item: T) => string,
    columnOf: (item: T) => string,
    valueOf: (item: T) => number,
    columns: string[] = [...new Set(items.map(columnOf))].sort()
): Pivot {
    const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);
    const rows = [...new Set(items.map(rowOf))].map((label) => {
        const values = columns.map((column) =>
            sum(items.filter((item) => rowOf(item) === label && columnOf(item) === column).map(valueOf)));
        return { label, values, total: sum(values) };
    });
    const columnTotals = columns.map((_, i) => sum(rows.map((row) => row.values[i])));
    return { columns, rows, columnTotals, total: sum(columnTotals) };
}
