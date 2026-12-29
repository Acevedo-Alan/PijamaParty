import { describe, expect, it } from 'vitest';
import { csvFile, parseCsv, plainCell } from './csv.ts';
import { audienceCode, readProductCsv, seasonCode } from './productCsv.ts';

const HEADER = 'nombre,descripcion,precio,categoria,talles,colores,stock';

/** The columns the file does not have. */
const absent = { sizePrices: '', material: '', season: '', audience: '' };

function file(...parts: BlobPart[]): File {
  return new File(parts, 'productos.csv', { type: 'text/csv' });
}

describe('CSV of products (UC-49)', () => {
  it('given a BOM, quotes, commas and line breaks inside a value, when read, then every text comes as it is', async () => {
    const reading = await readProductCsv(
      file('\uFEFF', `${HEADER}\r\n"Medias 3/4 ""LUNA""","Suaves, cómodas.\r\n\r\nTalle único 🧦",27800.50,Medias,"S, M",,\r\nBata,,100,Batas,,,`),
    );

    expect(reading).toEqual({
      status: 'read',
      misshapen: [],
      products: [
        {
          number: 1,
          name: 'Medias 3/4 "LUNA"',
          description: 'Suaves, cómodas.\r\n\r\nTalle único 🧦',
          price: '27800.50',
          category: 'Medias',
          sizes: 'S, M',
          colors: '',
          stock: '',
          ...absent,
        },
        { number: 2, name: 'Bata', description: '', price: '100', category: 'Batas', sizes: '', colors: '', stock: '', ...absent },
      ],
    });
  });

  it('given columns in another order, with accents, capitals and unknown ones, when read, then they are found by name', async () => {
    const reading = await readProductCsv(file('Categoría,PRECIO,Nombre,Descripción,url\nBatas,100,Bata,Suave,x\n'));

    expect(reading).toMatchObject({
      status: 'read',
      products: [{ name: 'Bata', description: 'Suave', price: '100', category: 'Batas', sizes: '', stock: '' }],
    });
  });

  it('given its own prices, material, season and audience, when read, then they come as written', async () => {
    const reading = await readProductCsv(
      file('nombre,descripcion,precio,categoria,talles,precios_por_talle,Material,Temporada,Público\nBata,,100,Batas,"S,M","S=90, M=",Algodón,Verano,Infantil\n'),
    );

    expect(reading).toMatchObject({
      status: 'read',
      products: [{ sizePrices: 'S=90, M=', material: 'Algodón', season: 'Verano', audience: 'Infantil' }],
    });
  });

  it('given the names the store shows, when sent, then they are the codes of the server whatever their case and accents', () => {
    expect(['Verano', 'MEDIA ESTACION', ' invierno ', '', 'Otoño'].map(seasonCode)).toEqual(['SUMMER', 'MID_SEASON', 'WINTER', '', 'Otoño']);
    expect(['Adultos', 'Mujer', 'hombre', ' UNISEX ', 'Unisex Adulto', 'WOMEN'].map(audienceCode)).toEqual(Array(6).fill('UNISEX'));
    expect(['Niños', 'ninos', 'NIÑO', 'Infantil', 'KIDS'].map(audienceCode)).toEqual(Array(5).fill('KIDS'));
    // The server refuses the rest (UC-49).
    expect(['Bebés', ''].map(audienceCode)).toEqual(['Bebés', '']);
  });

  it('given a row with a comma without quotes, when read, then only that row is set apart', async () => {
    const reading = await readProductCsv(file(`${HEADER}\nBata,Suave, linda,100,Batas,,,\n\nBuzo,,100,Buzos,,,\n`));

    expect(reading).toMatchObject({
      status: 'read',
      products: [{ number: 2, name: 'Buzo' }],
      misshapen: [{ number: 1, name: 'Bata' }],
    });
  });

  it.each([
    ['MISSING_COLUMNS', file('nombre;descripcion;precio;categoria\nBata;;100;Batas\n')],
    ['MISSING_COLUMNS', file('nombre,nombre,descripcion,precio,categoria\n')],
    ['MISSING_COLUMNS', file('')],
    ['NO_PRODUCTS', file(`${HEADER}\n\n`)],
    ['BROKEN_QUOTES', file(`${HEADER}\n"Bata,,100,Batas,,,\n`)],
    ['BROKEN_QUOTES', file(`${HEADER}\n"Bata"x,,100,Batas,,,\n`)],
    ['NOT_UTF8', file(new Uint8Array([0x6e, 0xf1, 0x6f]))],
    ['TOO_LARGE', file('a'.repeat(5 * 1024 * 1024 + 1))],
    ['TOO_MANY_PRODUCTS', file(`${HEADER}\n${'Bata,,100,Batas,,,\n'.repeat(1001)}`)],
  ])('given a file that cannot be used, when read, then it says %s', async (problem, bad) => {
    expect(await readProductCsv(bad)).toEqual({ status: 'refused', problem });
  });

  it('given any texts, when written and read again, then they are the same', async () => {
    const rows = [
      ['a,b', 'dijo "hola"', 'uno\ndos'],
      ['', 'ñandú', ' x '],
    ];

    const text = await csvFile(rows).text();

    expect(parseCsv(text.replace(/^\uFEFF/, ''))).toEqual(rows);
  });

  it('given a text a spreadsheet would run, when put in a cell, then it is plain text', () => {
    expect(['=1+1', '+54', '-3', '@x', 'Bata'].map(plainCell)).toEqual(["'=1+1", "'+54", "'-3", "'@x", 'Bata']);
  });
});
