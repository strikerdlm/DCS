"""Optional advisory model worksheet for the independent reviewer workbook."""

from openpyxl.styles import Alignment, Font, PatternFill, Protection
from openpyxl.worksheet.datavalidation import DataValidation

SHEET = "AI comparison"
GUIDE_LABEL = "Model comparison"
GUIDE_TEXT = (
    "Save your human vote on Review before opening AI comparison. "
    "On that tab, enter each model's name/version and its independent 1/0 votes. "
    "The AI result is the majority once all three votes are present."
)


def add_model_sheet(workbook, records):
    sheet = workbook.create_sheet(SHEET)
    sheet.append(("Model name / version", None, None, None))
    sheet.append(("Prompt / run ID", None, None, None))
    sheet.append(("Report title", "Model 1", "Model 2", "Model 3", "AI result (majority)", "Occurrence key"))
    for column, width in zip("ABCDEF", (65, 22, 22, 22, 21, 62), strict=True):
        sheet.column_dimensions[column].width = width
    for cell in sheet[3]:
        cell.font = Font(name="Arial", bold=True, color="FFFFFF")
        cell.fill = PatternFill("solid", fgColor="194757")
        cell.alignment = Alignment(vertical="center", wrap_text=True)
    sheet.row_dimensions[3].height = 32
    editable = PatternFill("solid", fgColor="DDEFF6")
    for number, record in enumerate(records, 4):
        votes = f"B{number}:D{number}"
        formula = (f'=IFERROR(IF(AND(COUNT({votes})=3,COUNTIF({votes},0)+COUNTIF({votes},1)=3),'
                   f'--(SUM({votes})>=2),""),"")')
        sheet.append((record["display_title"], None, None, None, formula, record["record_key"]))
        for col in ("A", "F"):
            sheet[f"{col}{number}"].data_type = "s"
        sheet[f"A{number}"].alignment = Alignment(wrap_text=True, vertical="center")
    for row in sheet.iter_rows(min_row=1, min_col=2, max_col=4):
        if row[0].row == 3:
            continue
        for cell in row:
            cell.fill = editable
            cell.protection = Protection(locked=False)
    validation = DataValidation(type="whole", operator="between", formula1="0", formula2="1",
                                allow_blank=True, showErrorMessage=True, errorStyle="stop")
    validation.error = "Enter 1, 0, or leave pending."
    sheet.add_data_validation(validation)
    validation.add(f"B4:D{sheet.max_row}")
    sheet.freeze_panes = "B4"
    sheet.auto_filter.ref = f"A3:F{sheet.max_row}"
    sheet.sheet_view.showGridLines = False
    sheet.protection.sheet = True
    sheet.protection.autoFilter = False
