export interface GroupObservation {
  group: string
  endpoint: string
  numerator: number
  denominator: number
  unit: string
  window: string
  protocol: string
  comparison: string
  locator: string
  sourceUrl: string
}

export interface GroupContext {
  profileId: string
  forecast: 'published-reference' | 'outside-domain'
  reason: string
  observations: readonly GroupObservation[]
}

const refresher: GroupObservation = {
  group: 'NASA JSC refresher trainees, 2012–2016, Profile III',
  endpoint: 'Diagnosed symptomatic DCS',
  numerator: 1,
  denominator: 148,
  unit: 'student-exposures',
  window: 'During or after training in JSC records. A uniform follow-up duration was not reported.',
  protocol: 'Refresher training at 25,000 ft with a rapid ascent from 8,000 ft and a brief hypoxia demonstration. Methods report 29 minutes of oxygen prebreathe, while Table II codes 30.',
  comparison: 'The peak altitude is similar. Ascent, breathing history and outcome window differ from the simulated ten-minute air plateau. Repeated attendance was possible.',
  locator: 'Conkin et al. (2018), NASA APT Profile Review pp. 942–943 and Table I p. 944, trainees, Profile III.',
  sourceUrl: 'https://asma.kglmeridian.com/downloadpdf/view/journals/amhp/89/11/article-p941.pdf#page=4',
}

const reasons: Record<string,string> = {
  nasa_2020_appendix_a_rest: 'NASA oxygen protocol at 6.0 psia. Eq. 7 estimates symptomatic DCS; Eqs. 5 and 6 estimate separate Doppler endpoints at four hours.',
  nasa_2020_table5: 'NASA Table 5, 6.5 psia, source male reference. Eq. 7 estimates cumulative symptomatic DCS. The report’s planning contour is approximately 3% at four hours. This pressure is outside the supported Doppler protocols.',
  nasa_2020_simple_oxygen: 'NASA resting-oxygen chamber scenario at 4.3 psia. Eq. 4 estimates symptomatic DCS; Eqs. 5 and 6 estimate cumulative any VGE and Grade IV VGE at four hours.',
  aviation_training: 'Ten minutes breathing air at altitude, with no source-matched simulated EVA activity or Doppler surveillance. NASA oxygen-chamber outcome equations do not cover this ascent and observation period.',
  extreme_63000: 'The 59-second ascent to 63,000 ft, 6.209 kPa terminal body pressure and one-second plateau exceed the pressure, gas and timing support of the clinical and Doppler equations. No source-matched group denominator or arterial-gas forecast is available.',
}
export function groupContextFor(profileId: string): GroupContext {
  if (!Object.hasOwn(reasons,profileId)) throw new RangeError('Unknown group comparison profile.')
  const eligible = profileId.startsWith('nasa_')
  return {
    profileId, forecast: eligible ? 'published-reference' : 'outside-domain',
    reason:reasons[profileId],
    observations: profileId === 'aviation_training' ? [refresher] : [],
  }
}
