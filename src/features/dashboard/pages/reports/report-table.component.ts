import { Component, Input } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Pivot, PivotRow } from './pivot';

export const formatMoney = (value: number, currency: string): string =>
    value.toLocaleString('en-NG', { style: 'currency', currency });

/** A table of groups with a bar per row comparing the row totals */
@Component({
    standalone: true,
    selector: 'app-report-table',
    imports: [CommonModule],
    templateUrl: './report-table.component.html'
})
export class ReportTableComponent {
    @Input({ required: true }) data!: Pivot;
    @Input({ required: true }) rowHeader!: string;
    /** Formats the values as money */
    @Input() currency?: string;
    /** Row left out of the bars, so a large leftover group doesn't flatten the rest */
    @Input() noBarFor?: string;

    format(value: number): string {
        return this.currency ? formatMoney(value, this.currency) : value.toLocaleString('en-US');
    }

    barWidth({ label, total }: PivotRow): number {
        const compared = this.data.rows.filter((row) => row.label !== this.noBarFor);
        const largest = Math.max(...compared.map((row) => row.total));
        return label !== this.noBarFor && largest ? (total / largest) * 100 : 0;
    }
}
