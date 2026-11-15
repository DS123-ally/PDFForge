import { PDFDocument, PDFName, PDFBool, PDFString } from "pdf-lib";
import { createFillablePdf } from "./fillable-pdf";
export async function createAdvancedForm() {
  const pdf = await PDFDocument.load(await createFillablePdf());
  const page = pdf.getPage(0),
    form = pdf.getForm();
  form
    .getRadioGroup("Priority")
    .addOptionToPage("Urgent", page, { x: 80, y: 400, width: 20, height: 20 });
  const list = form.createOptionList("Languages");
  list.addOptions(["English", "Hindi", "Greek"]);
  list.enableMultiselect();
  list.addToPage(page, { x: 30, y: 220, width: 230, height: 100 });
  const password = form.createTextField("Access code");
  password.enablePassword();
  password.addToPage(page, { x: 30, y: 150, width: 230, height: 30 });
  return pdf.save();
}

export async function createXfaForm() {
  const pdf = await PDFDocument.create();
  pdf.addPage([612, 792]);
  const template = `<template xmlns="http://www.xfa.org/schema/xfa-template/3.3/"><subform name="form1" layout="tb" locale="en_US"><pageSet><pageArea name="Page1" id="Page1"><contentArea x="0pt" y="0pt" w="612pt" h="792pt"/><medium short="612pt" long="792pt"/></pageArea></pageSet><subform name="body" layout="position" w="612pt" h="200pt"><field name="fullName" x="30pt" y="30pt" w="250pt" h="30pt"><ui><textEdit/></ui><font typeface="Helvetica" size="12pt"/><border><edge stroke="solid"/></border><value><text>Original XFA</text></value></field></subform></subform></template>`;
  const datasets = `<xfa:datasets xmlns:xfa="http://www.xfa.org/schema/xfa-data/1.0/"><xfa:data><form1><body><fullName>Original XFA</fullName></body></form1></xfa:data></xfa:datasets>`;
  const acro = pdf.context.obj({
    Fields: [],
    XFA: [
      PDFString.of("xdp:xdp"),
      pdf.context.register(
        pdf.context.stream('<xdp:xdp xmlns:xdp="http://ns.adobe.com/xdp/">'),
      ),
      PDFString.of("template"),
      pdf.context.register(pdf.context.stream(template)),
      PDFString.of("datasets"),
      pdf.context.register(pdf.context.stream(datasets)),
      PDFString.of("/xdp:xdp"),
      pdf.context.register(pdf.context.stream("</xdp:xdp>")),
    ],
  });
  pdf.catalog.set(PDFName.of("AcroForm"), pdf.context.register(acro));
  pdf.catalog.set(PDFName.of("NeedsRendering"), PDFBool.True);
  return pdf.save({ updateFieldAppearances: false });
}
