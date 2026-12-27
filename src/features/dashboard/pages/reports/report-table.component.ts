import { Component, Input } from '@angular/core';
import { CommonModule } from '@angular/common';
import { formatMoney } from './chart-format';
import { Pivot } from './pivot';

/** The exact numbers behind a chart */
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

    format(value: number): string {
        return this.currency ? formatMoney(value, this.currency) : value.toLocaleString('en-US');
    }
}
