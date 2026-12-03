import data from './doppler.json' with { type: 'json' }

export interface DopplerPoint {
  /** Minutes since arrival at 6.2 psia in the source study. */
  minute: number
  /** First-positive visits at this particular scheduled check. */
  firstDetections: number
  /** Visits first detected positive at or before this observation. */
  cumulative: number
  denominator: number
  /** Ordered Spencer I, II, III, IV counts among the newly detected visits only. */
  firstGradeCounts: readonly number[]
}
export interface DopplerSeries {
  id: string
  label: string
  restMin: number
  denominator: number
  /** Distribution across each visit's highest observed grade 0–IV over the entire session. */
  peakGradeCounts: readonly number[]
  points: readonly DopplerPoint[]
}
export const dopplerSeries: readonly DopplerSeries[] = data.groups
export const dopplerStudy = {
  citation: 'Dervay et al. (2002), Table III, printed p. 25.',
  sourceUrl: 'https://asma.kglmeridian.com/downloadpdf/view/journals/asem/73/1/article-p22.pdf#page=4',
  abstractUrl: 'https://pubmed.ncbi.nlm.nih.gov/11817616/',
  population: '20 crossover completers (15 men, 5 women), each tested under all three rest conditions.',
  protocol: '150 knee bends in 10 minutes at sea level, then 0, 60 or 120 minutes of rest. No ground oxygen prebreathe. Ascent at 5,000 ft/min to 6.2 psia (~22,000 ft), 100% oxygen from ascent, seated for 120 minutes at altitude.',
  acquisition: 'At 15-minute intervals: three seated right hip/knee flexions, 30 seconds of precordial Doppler, then the same on the left.',
  endpoint: 'Cumulative first detection of Spencer I–IV venous gas in the pulmonary artery.',
  scope: 'Table III records first detection and first and highest grades per visit. A subsequent visit grade or bubble concentration cannot be reconstructed between or at later checks.',
} as const

export const dopplerSeverityStudy = {
  citation: 'Dervay et al. (2002), Figure 2, printed p. 25.',
  subsetParticipants: 10,
  measurementDenominator: null,
  endpoint: 'Percent of measurements graded Spencer III or IV at each scheduled check, among participants who ever demonstrated VGE.',
  course: 'In the immediate-decompression arm the high-grade measurement percentage rose through the first hour and varied later. This describes the selected subset and differs from the cumulative first-detection series for all completers.',
  sourceUrl: dopplerStudy.sourceUrl,
} as const

/** Last completed source observation. No examination is encoded at minute zero. */
export function dopplerObservationAt(series: DopplerSeries, minute: number): DopplerPoint | null {
  if (!Number.isFinite(minute) || minute < 0 || minute > 120) throw new RangeError('Doppler study time must lie within 0–120 minutes.')
  const index = Math.floor(minute / 15) - 1
  return index < 0 ? null : series.points[index]
}

/** All three descriptive contrasts at the last completed source check. */
export function dopplerPairedAt(minute: number) {
  const observation = dopplerObservationAt(dopplerSeries[0], minute)
  if (observation === null) return null
  const index = observation.minute / 15 - 1
  return data.pairedComparisons.map(({ restMin, points }) => ({ restMin, point: points[index] }))
}
