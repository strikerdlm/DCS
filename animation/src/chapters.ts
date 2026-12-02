export const sources = {
  bloodWater: ["Water vapor pressure of blood and plasma", "Grollman · direct canine measurements at 37.5 °C", "https://pmc.ncbi.nlm.nih.gov/articles/PMC2140995/"],
  localPressure: ["Counterpressure and body-fluid vaporization", "NASA technical report · hydrostatic and tensile effects in tissues and blood vessels", "https://ntrs.nasa.gov/api/citations/19720017483/downloads/19720017483.pdf#page=118"],
  septum: ["Adult human alveolar capillary network", "Rößler et al. · serial sections and 3D reconstruction, figure 6", "https://pmc.ncbi.nlm.nih.gov/articles/PMC12122371/#Fig6"],
  serial: ["Exercise and precordial Doppler at altitude", "Dervay et al. (2002) · Table III, p. 25 · complete crossover participants", "https://asma.kglmeridian.com/downloadpdf/view/journals/asem/73/1/article-p22.pdf#page=4"],
  cordAtlas: ["Gross anatomy of the central nervous system", "OpenStax · Anatomy and Physiology, §13.2, brainstem and cord", "https://openstax.org/books/anatomy-and-physiology-2e/pages/13-2-the-central-nervous-system"],
  grayCord: ["Anterior and posterior spinal cord", "Gray’s Anatomy (1918) · figure 663, enlargements and conus", "https://commons.wikimedia.org/wiki/File:Gray663.png"],
  grayBrain: ["Mid-sagittal brain", "Gray’s Anatomy (1918) · figure 715, pons, medulla and cerebellum", "https://commons.wikimedia.org/wiki/File:Gray715.png"],
  water: ["Water saturation at 37 °C", "NISTIR 5078 · Table 1, saturated water", "https://www.nist.gov/system/files/documents/srd/NISTIR5078-Tab1.pdf"],
  ebullism: ["Depressurization and ebullism", "NASA Office of the Chief Health and Medical Officer · Spaceflight Mishap Investigation Handbook, chapter 2", "https://www.nasa.gov/wp-content/uploads/2021/06/spaceflight-mishap-handbook_tagged.pdf#page=38"],
  suit: ["Dressing for Altitude", "NASA · pressure suits, exposed saliva and the Armstrong line", "https://www.nasa.gov/wp-content/uploads/2023/03/dressing-for-altitude-ebook-tagged.pdf#page=80"],
  henry: [
    "Henry’s law solubility constant",
    "IUPAC Gold Book · equilibrium thermodynamics",
    "https://goldbook.iupac.org/terms/view/09024",
  ],
  boyle: [
    "Pressure and gas volume",
    "NASA Glenn Research Center · Boyle’s law",
    "https://www.grc.nasa.gov/www/k-12/airplane/aboyle.html",
  ],
  model: [
    "Probability of decompression sickness and venous gas emboli",
    "NASA/TP–2020–220529 · §5.1 and Appendix A",
    "https://ntrs.nasa.gov/citations/20200004317",
  ],
  nasa: [
    "Decompression sickness technical brief",
    "NASA Office of the Chief Health and Medical Officer · OCHMO-TB-037",
    "https://www.nasa.gov/wp-content/uploads/2023/12/ochmo-tb-037-decompression-sickness.pdf",
  ],
  faa: [
    "Altitude-induced decompression sickness",
    "FAA Civil Aerospace Medical Institute · clinical manifestations",
    "https://www.faa.gov/pilots/safety/pilotsafetybrochures/media/dcs.pdf",
  ],
  doppler: [
    "Venous gas emboli after altitude decompression",
    "Webb et al. · hypobaric exposure and ultrasound",
    "https://pubmed.ncbi.nlm.nih.gov/3363750/",
  ],
  knee: [
    "Roentgenographic demonstration of gas in joints at altitude",
    "Thomas & Williams · high-altitude radiographs",
    "https://doi.org/10.1148/44.3.259",
  ],
  leftHeart: [
    "Left ventricular gas emboli in hypobaric exposures",
    "Pilmanis et al. · echocardiography and septal evaluation",
    "https://pubmed.ncbi.nlm.nih.gov/8908349/",
  ],
  spinal: [
    "Type II altitude decompression sickness",
    "USAF clinical series · neurological presentations",
    "https://pubmed.ncbi.nlm.nih.gov/2653301/",
  ],
  lungs: [
    "Pulmonary decompression sickness at altitude",
    "Balldin, Pilmanis & Webb · 2,525 chamber exposures",
    "https://ntrs.nasa.gov/citations/20040088016",
  ],
  cns: [
    "Neurological altitude decompression sickness among U-2 pilots",
    "Clinical series · 2002–2009",
    "https://pubmed.ncbi.nlm.nih.gov/21748904/",
  ],
  brain: [
    "Severe neurological decompression sickness in a U-2 pilot",
    "Clinical case · focal cerebral injury",
    "https://pubmed.ncbi.nlm.nih.gov/20058739/",
  ],
} as const;
export type SourceKey = keyof typeof sources;
interface Chapter {
  id: string;
  plate?: string;
  short: string;
  name: string;
  scale: string;
  subtitle: string;
  mechanism: string;
  boundary: string;
  callout: string;
  x: number;
  y: number;
  sources: SourceKey[];
}
export const chapters: Chapter[] = [
  {
    id: "molecular",
    short: "Gas laws",
    name: "Dissolved nitrogen",
    scale: "Molecular scale",
    subtitle:
      "Pressure sets the equilibrium concentration of nitrogen in solution.",
    mechanism:
      "At constant temperature, Henry’s law relates equilibrium dissolved nitrogen concentration to nitrogen partial pressure. Switching to oxygen lowers the inspired nitrogen target. Nitrogen already in tissue leaves over time as blood carries it to the lungs.",
    boundary:
      "The paired spheres represent N₂. The field of view combines molecular and tissue scales. The model reports relative concentration at fixed solubility.",
    callout: "N₂ molecule",
    x: 61,
    y: 40,
    sources: ["henry", "model"],
  },
  {
    id: "cellular",
    short: "Cell exchange",
    name: "A pressure gradient",
    scale: "Cellular scale",
    subtitle:
      "During ascent, ambient pressure can fall faster than tissue nitrogen tension.",
    mechanism:
      "A positive tissue nitrogen tension minus ambient pressure is a gas-growth driving term in this simplified compartment. For an existing free pocket with fixed gas content and temperature, Boyle’s law gives V/V₀ = P₀/P. Radius changes with the cube root of that ratio.",
    boundary:
      "Surface tension, tissue elasticity and gas diffusion also influence a biological bubble. The Boyle reference illustrates only expansion from a pressure change.",
    callout: "Erythrocyte",
    x: 32,
    y: 38,
    sources: ["boyle", "model", "nasa"],
  },
  {
    id: "tissue",
    short: "Tissue gas",
    name: "Extravascular bubbles",
    scale: "Tissue scale",
    subtitle:
      "Dissolved gas can diffuse into a persistent gas nucleus as pressure falls.",
    mechanism:
      "Gas solubility and perfusion differ between fat, muscle, skin and connective tissue. During decompression these differences allow tissue tensions to lag by different amounts. A surviving nucleus can grow by diffusion when local gas tensions permit it.",
    boundary:
      "The tracked cavity begins as an assumed 10 μm sheltered gas nucleus. The model balances diffusion, curvature pressure and ambient pressure after release. A tissue-specific bubble count or radius distribution requires further measurements.",
    callout: "Subcutaneous fat",
    x: 56,
    y: 60,
    sources: ["nasa", "faa", "model"],
  },
  {
    id: "venous",
    short: "Venous return",
    name: "Venous gas emboli",
    scale: "Whole-body scale",
    subtitle:
      "Intravascular bubbles travel with venous return toward the right heart.",
    mechanism:
      "Peripheral veins drain into the venae cavae. Bubbles can pass through the right atrium and right ventricle into the pulmonary arteries. Ultrasound can detect VGE during surveillance, including in symptom-free exposures.",
    boundary:
      "Any VGE, Grade IV VGE and symptomatic DCS are separately defined outcomes. The chamber study replay gives the first positive visit and first Spencer grade under three rest conditions. The moving venous tracers represent possible paths.",
    callout: "Venous return",
    x: 49,
    y: 39,
    sources: ["serial","doppler", "model", "nasa"],
  },
  {
    id: "joint",
    short: "Joint pain",
    name: "Periarticular gas",
    scale: "Joint scale · Type I",
    subtitle:
      "A deep, aching joint is a characteristic musculoskeletal presentation.",
    mechanism:
      "Gas in or near a joint is one proposed source of pain. The knee view localizes a possible periarticular site near capsule and tendon. Other Type I presentations include localized skin symptoms and lymphatic swelling.",
    boundary:
      "Pain does not identify a specific bubble. A person may experience joint symptoms alone, and severe manifestations may appear independently.",
    callout: "Periarticular tissue",
    x: 73,
    y: 40,
    sources: ["knee", "faa", "nasa"],
  },
  {
    id: "pulmonary",
    plate: "pulmonary-atlas",
    short: "Pulmonary bed",
    name: "Pulmonary filtration",
    scale: "Cardiopulmonary scale · Type II",
    subtitle:
      "Follow venous bubbles into the septal capillaries and dissolved nitrogen across the air–blood barrier.",
    mechanism:
      "Venous blood enters the lung through pulmonary arterioles and drains through septal capillaries into pulmonary venules. A bubble can lodge and exchange nitrogen with plasma. Dissolved nitrogen diffuses across the air–blood barrier down its partial-pressure gradient. A large intravascular gas burden can obstruct perfusion and contribute to chokes, with chest pain, cough and breathlessness.",
    boundary:
      "In a chamber series, 29 of 2,525 exposures had pulmonary symptoms. Only three had the full triad. This chapter illustrates the severe branch of the pathway.",
    callout: "Pulmonary vessels",
    x: 65,
    y: 44,
    sources: ["septum", "lungs", "leftHeart", "henry"],
  },
  {
    id: "arterial",
    plate: "atrial-atlas",
    short: "Arterial transit",
    name: "Right-to-left passage",
    scale: "Cardiac scale · Conditional route",
    subtitle:
      "Venous gas can reach the systemic circulation if it crosses a right-to-left pathway.",
    mechanism:
      "A pressure gradient across a patent foramen ovale can allow a bubble to cross from right atrium to left atrium. A separate possible pathway runs through the pulmonary circulation to a pulmonary vein. From the left atrium, blood enters the left ventricle and aorta.",
    boundary:
      "The 3D route selector compares two conditional mechanisms. Left-heart gas has been observed at altitude, including in subjects with no detected septal defect. The crossing site in those subjects is uncertain. Pulmonary barotrauma is a separate source of arterial gas.",
    callout: "Oval fossa",
    x: 37,
    y: 49,
    sources: ["leftHeart", "nasa", "faa"],
  },
  {
    id: "neural",
    plate: "neural-atlas",
    short: "Neurological DCS",
    name: "Central nervous injury",
    scale: "Neural scale · Type II",
    subtitle:
      "Cerebral and spinal involvement can produce distinct neurological deficits.",
    mechanism:
      "Cerebral involvement can affect cognition, vision or focal motor function. Spinal involvement can affect strength, sensation and bladder function. Possible mechanisms include arterial embolization, local tissue gas and impaired spinal venous outflow with secondary ischemic and inflammatory injury.",
    boundary:
      "One U-2 pilot reported knee pain before cognitive deterioration, with hypoxia complicating the later course. Neurological DCS can also present independently. The brain and cord highlights show alternative injury sites.",
    callout: "Thoracic cord",
    x: 84,
    y: 48,
    sources: ["grayBrain","grayCord","cordAtlas","brain", "cns", "spinal", "faa"],
  },
  {
    id: "ebullism", plate: "armstrong-thermal-baseline", short: "Ebullism", name: "The Armstrong line",
    scale: "Whole blood · Free surface",
    subtitle: "Watch neighboring samples at the same pressure as cooling changes whether surface vapor can persist.",
    mechanism: "At 63,000 ft both exposed surfaces reach 6.209 kPa. The 37 °C sample has a modeled vapor pressure of 6.251 kPa. In the second dish, a prescribed fall to 36.75 °C over one second lowers the vapor pressure below ambient. Its illustrated surface relief returns to baseline while the warm surface remains raised.",
    boundary: "Laboratory measurements establish the vapor-pressure depression of blood relative to pure water. The simulation assumes a water activity of 0.995. The cooling rate, illustrated surface relief and 1.000 kPa of gauge pressure in the comparison vessel are prescribed. Human vascular pressures and actual cooling rates vary by site and exposure.",
    callout: "Exposed blood surfaces", x: 28, y: 50, sources: ["water","bloodWater","localPressure","ebullism"],
  },
];
