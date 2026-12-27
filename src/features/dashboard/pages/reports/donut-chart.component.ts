import { Component, Input, OnChanges } from '@angular/core';
import { CommonModule } from '@angular/common';
import { formatPercent } from './chart-format';

export interface Slice {
    label: string;
    value: number;
    color: string;
}

/** Shares of one whole. The list beside it carries every value, so nothing depends on colour or hover. */
@Component({
    standalone: true,
    selector: 'app-donut-chart',
    imports: [CommonModule],
    templateUrl: './donut-chart.component.html'
})
export class DonutChartComponent implements OnChanges {
    @Input({ required: true }) slices!: Slice[];
    @Input({ required: true }) centerLabel!: string;
    @Input() format = (value: number): string => value.toLocaleString('en-US');
    /** Shorter format for the middle of the ring */
    @Input() formatCenter?: (value: number) => string;

    readonly percent = formatPercent;
    active: Slice | null = null;
    total = 0;
    /** Ring segments as percentages of the circle, with a small gap when there is more than one */
    segments: { slice: Slice; length: number; offset: number }[] = [];

    ngOnChanges(): void {
        this.active = null;
        this.total = this.slices.reduce((sum, { value }) => sum + value, 0);
        const shown = this.slices.filter(({ value }) => value > 0);
        const gap = shown.length > 1 ? 0.8 : 0;
        let start = 0;
        this.segments = shown.map((slice) => {
            const share = (slice.value / this.total) * 100;
            const segment = { slice, length: Math.max(share - gap, 0.4), offset: -start };
            start += share;
            return segment;
        });
    }

    center(value: number): string {
        return (this.formatCenter ?? this.format)(value);
    }
}
