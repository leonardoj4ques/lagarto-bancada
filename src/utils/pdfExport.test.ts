import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateInfusion, createInitialBatchForm } from './infusionMath';
import { buildPdfFilename, createInfusionPdfDocument } from './pdfExport';

test('buildPdfFilename produces clean cross-platform PDF names with brand, recipe, and batch code', () => {
  assert.equal(
    buildPdfFilename({
      brandName: 'LAGARTO',
      recipeName: 'Gin de Pitanga',
      batchCode: '02/26',
      mode: 'ficha',
    }),
    'LAGARTO_Gin-de-Pitanga_02-26.pdf'
  );

  assert.equal(
    buildPdfFilename({
      brandName: 'Bar do Zé',
      recipeName: 'Butiá com Gengibre',
      batchCode: '11/26',
      mode: 'rotulo',
    }),
    'Bar-do-Ze_Butia-com-Gengibre_11-26_Rotulo.pdf'
  );

  assert.equal(
    buildPdfFilename({
      brandName: '',
      recipeName: '',
      batchCode: '05/26',
      mode: 'ficha',
    }),
    'LAGARTO_Lote-05-26.pdf'
  );

  assert.equal(
    buildPdfFilename({
      brandName: 'LAGARTO',
      recipeName: '',
      batchCode: '',
      mode: 'ficha',
    }),
    'LAGARTO_Ficha-Tecnica.pdf'
  );

  assert.equal(
    buildPdfFilename({
      brandName: 'LAGARTO',
      recipeName: '',
      batchCode: '',
      mode: 'rotulo',
    }),
    'LAGARTO_Rotulo-Fisico.pdf'
  );
});

test('createInfusionPdfDocument generates valid A4 PDF binary for Ficha Completa and Rótulo Físico', () => {
  const form = createInitialBatchForm();
  form.recipeName = 'Gin de Pitanga';
  form.batchCode = '02/26';
  form.origin = 'Pomar local';
  form.benchNotes = 'Coar em voal duplo após 18 dias.';
  form.liquids = [
    {
      id: 'l1',
      name: 'Gin',
      volumeMl: '1000',
      abvPercent: '43',
      sugarGPerMl: '0',
    },
    {
      id: 'l2',
      name: 'Xarope de mel 1:1',
      volumeMl: '120',
      abvPercent: '0',
      sugarGPerMl: '0,47',
    },
  ];
  form.fruits = [
    {
      id: 'f1',
      botanicalId: 'factory-pitanga',
      name: 'Pitanga',
      weightG: '350',
      usablePulpPercent: '85',
      moisturePercent: '89',
      extractionMode: 'longa_100',
      extractionFactorPercent: '100',
    },
  ];
  form.sugarGrams = '40';
  form.recoveredVolumeMl = '1180';

  const result = calculateInfusion(form);

  const fichaDoc = createInfusionPdfDocument(form, result, {
    brandName: 'LAGARTO',
    statusLabel: 'Filtrado',
    mode: 'ficha',
  });
  const fichaBytes = new Uint8Array(fichaDoc.output('arraybuffer'));
  const fichaHeader = new TextDecoder('ascii').decode(fichaBytes.slice(0, 8));
  assert.match(fichaHeader, /^%PDF-/);
  assert.ok(fichaBytes.byteLength > 1500);
  assert.equal(fichaDoc.getNumberOfPages(), 1);

  const rotuloDoc = createInfusionPdfDocument(form, result, {
    brandName: 'Bar do Zé',
    statusLabel: 'Filtrado',
    mode: 'rotulo',
  });
  const rotuloBytes = new Uint8Array(rotuloDoc.output('arraybuffer'));
  const rotuloHeader = new TextDecoder('ascii').decode(rotuloBytes.slice(0, 8));
  assert.match(rotuloHeader, /^%PDF-/);
  assert.ok(rotuloBytes.byteLength > 1000);
});

test('createInfusionPdfDocument paginates cleanly when recipe has many botanicals', () => {
  const form = createInitialBatchForm();
  form.recipeName = 'Amaro Botânico Composto';
  form.batchCode = '20/26';
  form.fruits = Array.from({ length: 24 }, (_, idx) => ({
    id: `f-${idx}`,
    botanicalId: `b-${idx}`,
    name: `Botânico Experimental ${idx + 1}`,
    weightG: '50',
    usablePulpPercent: '100',
    moisturePercent: '76',
    extractionMode: 'longa_100',
    extractionFactorPercent: '100',
  }));
  const result = calculateInfusion(form);

  const doc = createInfusionPdfDocument(form, result, {
    brandName: 'LAGARTO',
    mode: 'ficha',
  });
  assert.ok(doc.getNumberOfPages() >= 2);
});
