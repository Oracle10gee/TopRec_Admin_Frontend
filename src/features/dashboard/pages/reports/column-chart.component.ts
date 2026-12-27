import { Component, ElementRef, Input, OnChanges } from '@angular/core';
import { CommonModule } from '@angular/common';
import { formatMoney, formatShortMoney } from './chart-format';
import { Pivot, PivotRow } from './pivot';

interface Column {
    row: PivotRow;
    month: string;
    year: string; // only on the first column and each January
    description: string;
    parts: { value: number; color: string }[]; // top first
}

/** Stacked columns: one per month, with one colour per table column */
@Component({
    standalone: true,
    selector: 'app-column-chart',
    imports: [CommonModule],
    templateUrl: './column-chart.component.html'
})
export class ColumnChartComponent implements OnChanges {
    @Input({ required: true }) data!: Pivot;
    @Input({ required: true }) colors!: string[];
    @Input({ required: true }) currency!: string;

    ticks: number[] = [];
    columns: Column[] = [];
    active: PivotRow | null = null;
    tooltipLeft = 0;

    constructor(private host: ElementRef<HTMLElement>) { }

    ngOnChanges(): void {
        this.active = null;
        this.ticks = this.getTicks();
        this.columns = this.data.rows.map((row, i) => {
            const [month, year] = row.label.split(' ');
            return {
                row,
                month,
                year: i === 0 || month === 'Jan' ? year : '',
                description: this.describe(row),
                parts: row.values
                    .map((value, j) => ({ value, color: this.colors[j] }))
                    .filter(({ value }) => value > 0)
                    .reverse()
            };
        });
    }

    /** Round axis values from the top down to 0 */
    private getTicks(): number[] {
        const largest = Math.max(...this.data.rows.map((row) => row.total), 1);
        const rough = largest / 5;
        const power = 10 ** Math.floor(Math.log10(rough));
        const step = [1, 2, 2.5, 5, 10].map((n) => n * power).find((n) => n >= rough)!;
        const count = Math.ceil(largest / step);
        return Array.from({ length: count + 1 }, (_, i) => (count - i) * step);
    }

    height(value: number): number {
        return (value / this.ticks[0]) * 100;
    }

    show(row: PivotRow, event: Event): void {
        const column = (event.currentTarget as HTMLElement).getBoundingClientRect();
        const chart = this.host.nativeElement.getBoundingClientRect();
        const width = 240;
        // Beside the column so it stays visible: on the right, or on the left when there is no room
        const right = column.right - chart.left;
        this.tooltipLeft = right + width <= chart.width ? right : Math.max(column.left - chart.left - width, 0);
        this.active = row;
    }

    money = (value: number): string => formatMoney(value, this.currency);
    shortMoney = (value: number): string => formatShortMoney(value, this.currency);

    private describe(row: PivotRow): string {
        const parts = this.data.columns.map((name, i) => `${name} ${this.money(row.values[i])}`);
        return `${row.label}: ${this.money(row.total)}. ${parts.join(', ')}`;
    }
}
