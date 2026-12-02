"""Anatomical scene definitions. Points use the atlas frame (left, posterior, cranial), mm."""

CENTERS = {
    "body": (0, -97, 780),
    "thorax": (0, -100, 1240),
    "knee": (79, -88, 379),
    "cns": (0, -81, 1330),
    "oral": (0, -145, 1453),
}
LOBE_FILES = {
    "right_upper_lobe": "FMA7333",
    "right_middle_lobe": "FMA7383",
    "right_lower_lobe": "FMA7337",
    "left_upper_lobe": "FMA7370",
    "left_lower_lobe": "FMA7371",
}
KNEE_MUSCLE_FILES = {
    "vastus_medialis": "FMA38933",
    "medial_gastrocnemius": "FMA45958",
    "lateral_gastrocnemius": "FMA45961",
}
CAVITIES = {
    "right_atrium": "FJ2424",
    "right_ventricle": "FJ2423",
    "left_atrium": "FJ2425",
    "left_ventricle": "FJ2422",
}
# Illustrated paths were placed on the registered atlas. The distal endpoints, transit rates,
# and atrial opening have no specimen-specific functional measurements.
IVC = [(-11, -118, 954), (-14, -119, 1020), (-15, -115, 1100), (-16, -116, 1189), (-19, -120, 1220)]
PULMONARY = IVC[-2:] + [
    (-14, -134, 1223),
    (8, -153, 1201),
    (17, -151, 1234),
    (24, -145, 1260),
    (26, -132, 1276),
    (28, -117, 1284),
    (37, -102, 1282),
    (35, -91, 1291),
    (44, -87, 1313),
    (47, -87, 1329),
]
LEFT_SYSTEMIC = [
    (19, -101, 1239),
    (31, -122, 1222),
    (41, -138, 1207),
    (27, -132, 1231),
    (12, -124, 1250),
    (9, -124, 1275),
    (6, -116, 1295),
    (14, -94, 1306),
    (18, -105, 1321),
    (19, -105, 1360),
]
ROUTES = {
    "oral": {},
    "body": {
        "venous": [
            (50, -143, 815),
            (36, -115, 847),
            (20, -88, 890),
            (12, -92, 913),
            (-8, -110, 945),
        ]
        + IVC
    },
    "thorax": {
        "pulmonary": PULMONARY,
        "pfo": IVC[-2:] + [(-10, -117, 1238), (0, -112, 1241), (9, -109, 1243)] + LEFT_SYSTEMIC,
        "transpulmonary": PULMONARY
        + [
            (49, -86, 1338),
            (54, -90, 1341),
            (55, -94, 1329),
            (54, -94, 1299),
            (48, -93, 1270),
            (37, -96, 1256),
        ]
        + LEFT_SYSTEMIC,
    },
    "knee": {},
    "cns": {
        "cerebral": [
            (29, -103, 1447),
            (28, -106, 1465),
            (22, -109, 1490),
            (15, -107, 1515),
            (13, -106, 1531),
            (10, -115, 1538),
            (5, -119, 1544),
        ]
    },
}
LANDMARKS = {
    "oral": {},
    "body": {"heart": (-10, -115, 1220), "knee": (79, -101, 375), "brain": (0, -82, 1571)},
    "thorax": {
        "right_atrium": (-18, -120, 1219),
        "left_atrium": (22, -102, 1238),
        "pulmonary": (47, -87, 1329),
        "lung": (47, -87, 1329),
        "septum": (0, -112, 1241),
    },
    "knee": {
        "periarticular": (40, -96, 383),
        "capsule": (40, -96, 383),
        "joint": (75, -86, 369),
        "tendon": (70, -114, 365),
    },
    "cns": {
        "spinal": (-0.63, -27.80, 1200),
        "cerebral": (5, -119, 1544),
        "brain": (26, -90, 1580),
        "brainstem": (0, -77, 1498),
    },
}
# Atlas millimetres. The two upper stations overlap the paired medullary
# surfaces. Inferior stations fit the sagittal bony canal at x = -0.63 mm.
# Widths are schematic. Gray 663 guides the enlargements and tapered conus.
CORD = [
    (-0.63, -59.10, 1472, 5.5),
    (-0.63, -59.10, 1468, 5.7),
    (-0.63, -62.26, 1448, 5.9),
    (-0.63, -68.00, 1419, 6.9),
    (-0.63, -70.15, 1410, 7.1),
    (-0.63, -69.40, 1405, 7.2),
    (-0.63, -68.50, 1400, 7.2),
    (-0.63, -70.50, 1397, 7.2),
    (-0.63, -67.80, 1388, 7.1),
    (-0.63, -64.00, 1374, 6.6),
    (-0.63, -61.63, 1364, 6.3),
    (-0.63, -52.63, 1340, 5.7),
    (-0.63, -46.66, 1324, 5.3),
    (-0.63, -37.85, 1300, 4.9),
    (-0.63, -33.55, 1280, 4.8),
    (-0.63, -34.00, 1262, 4.7),
    (-0.63, -27.91, 1240, 4.6),
    (-0.63, -27.80, 1200, 4.7),
    (-0.63, -31.48, 1185, 4.8),
    (-0.63, -35.63, 1160, 4.9),
    (-0.63, -35.78, 1148, 5.1),
    (-0.63, -43.35, 1120, 5.4),
    (-0.63, -48.56, 1106, 5.9),
    (-0.63, -51.36, 1090, 6.1),
    (-0.63, -60.49, 1060, 5.5),
    (-0.63, -66.31, 1048, 3.6),
    (-0.63, -68.65, 1042, 1.1),
    (-0.63, -69.34, 1040, 0.45),
]


def gltf_point(stage, pt):
    cx, cy, cz = CENTERS[stage]
    x, y, z = pt
    return [round((x - cx) / 1000, 6), round((z - cz) / 1000, 6), round((cy - y) / 1000, 6)]
