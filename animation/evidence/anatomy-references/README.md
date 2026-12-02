# Reference plates for the Armstrong line extension

Firecrawl located the original-file links and license statements on Wikimedia Commons. On 2 December 2026 the source images below were retrieved at their original resolution, inspected and supplied to ImageGen as spatial references. They come from the public-domain 20th U.S. edition of *Gray's Anatomy of the Human Body* (1918). The Commons records for plates 493 and 1014 credit Henry Vandyke Carter.

| Archived image | Anatomy used in the illustration | Rights and source record |
| --- | --- | --- |
| [Gray1014.png](Gray1014.png) | The median tongue sulcus, dental arch and palate orient the frontal oral image. | [Plate 1014, mouth cavity](https://commons.wikimedia.org/wiki/File:Gray1014.png) |
| [Heart-and-lungs.jpg](Heart-and-lungs.jpg) | The relative positions of the anterior heart, pulmonary trunk and two lungs guide the pulmonary illustration. | [Heart and lungs](https://commons.wikimedia.org/wiki/File:Heart-and-lungs.jpg) |
| [Gray493.png](Gray493.png) | The opened right atrium and ventricle orient the oval fossa, tricuspid valve and outflow tract. | [Plate 493, right heart](https://commons.wikimedia.org/wiki/File:Gray493.png) |
| [Gray715.png](Gray715.png) | Median sagittal brain, brainstem and cerebellum. | [Gray 715](https://commons.wikimedia.org/wiki/File:Gray715.png) |
| [Gray663.png](Gray663.png) | The cord enlargements and conus in ventral and dorsal views. | [Gray 663](https://commons.wikimedia.org/wiki/File:Gray663.png) |

The neurological image incorporates both views as separately scaled specimens. [CNS prompt](../../public/plates/prompts-cns.json) · [Anatomy review](../anatomy-review.md)

Each new illustrated plate shows baseline anatomy. Interactive tracers and the 3D moisture film carry the conditional physiology. The film and its markers use authored geometry. The oral mesh uses registered BodyParts3D v4 surfaces with original anatomical identifiers. The final oral cutaway can be compared with a lit render from the editable master. [ImageGen prompts](../../public/plates/prompts-extension.json) · [Asset and source file hashes](../model-evidence-manifest.json) · [Blender reference render](../../qa/blender/oral-reference.png) · [Geometry licenses](../../public/meshes/CREDITS.txt)

## Mechanism sources

### Alveolar capillary references

Firecrawl retrieved the figure locators and rights on 2 December 2026. The native Blender model and the ImageGen plate both use these references. The model is an authored piece of adult septum. Its capillary diameters, inlet, outlet and illustrative wider connection are explicit design inputs. The figure supplies evidence for the looping architecture and its position within the septum.

| Archived original | Source, license and use |
| --- | --- |
| [Adult septal capillary network, figure 6](adult-alveolar-capillaries-fig6.jpg) | Giacomo Rößler, Jonas Labode, Julia Schipke, Stefan A. Tschanz and Christian Mühlfeld. *Three-dimensional characteristics of the alveolar capillary network in infant and adult human lungs*. Figure 6 shows reconstructions from a 20-year-old adult. The archived figure is unchanged. The new illustrations and geometry reinterpret the network and add flow tracers. [Original figure](https://pmc.ncbi.nlm.nih.gov/articles/PMC12122371/#Fig6) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| [Alveolus diagram](Alveolus_diagram.svg) | LadyofHats, public-domain dedication. The capillary bed surrounding alveolar airspaces and the inflow/outflow arrangement guided orientation. ImageGen received the published 960 px raster of this SVG and the adult figure above. [Author and source file](https://commons.wikimedia.org/wiki/File:Alveolus_diagram.svg) · [ImageGen prompt](../../public/plates/prompts-pulmonary.json) |

NASA’s mishap handbook describes extreme depressurization and ebullism. Its pressure-suit history describes exposed oral moisture. NIST supplies the temperature-dependent liquid–vapor equilibrium pressure. These sources inform the oral scene. The pressure history is a synthetic input to repository physics and the graphic does not represent a participant or measured bubble population. [NASA handbook](https://www.nasa.gov/wp-content/uploads/2021/06/spaceflight-mishap-handbook_tagged.pdf#page=38) · [NASA pressure suit history](https://www.nasa.gov/wp-content/uploads/2023/03/dressing-for-altitude-ebook-tagged.pdf#page=80) · [NISTIR 5078, Table 1](https://www.nist.gov/system/files/documents/srd/NISTIR5078-Tab1.pdf)

Tavily and Consensus were used for background discovery on altitude DCS and embolic pathways. The existing hypobaric echocardiography report supports possible left-heart gas. The NASA reference model supplies the defined symptomatic and Doppler endpoints for compatible scenarios. Neither supplies organ-specific AGE or VGE rates for a 63,000-ft exposure. This extension contributes visual and physical teaching material. [Altitude echocardiography](https://pubmed.ncbi.nlm.nih.gov/8908349/) · [NASA chamber model](https://ntrs.nasa.gov/citations/20200004317)
