import { guessField, parseCsv, splitTags, toCsv } from './csv'

describe('reading CSV', () => {
  it('handles quotes, commas and line breaks inside cells, and Excel’s BOM', () => {
    const text = '\uFEFFName,Notes\r\n"Santos, Ana","Likes ""oat"" milk\nand croissants"\r\nLeo,\r\n'
    expect(parseCsv(text)).toEqual([['Name', 'Notes'], ['Santos, Ana', 'Likes "oat" milk\nand croissants'], ['Leo', '']])
  })

  it('reads semicolon files (common in Europe) and skips blank lines', () => {
    expect(parseCsv('Name;Email\nAna;ana@x.test\n\n;\nBen;ben@x.test')).toEqual([['Name', 'Email'], ['Ana', 'ana@x.test'], ['Ben', 'ben@x.test']])
  })

  it('reads 500 rows', () => {
    const text = 'Name,Email\n' + Array.from({ length: 500 }, (_, i) => `Customer ${i},c${i}@x.test`).join('\n')
    expect(parseCsv(text)).toHaveLength(501)
  })
})

describe('writing CSV', () => {
  it('quotes what needs quoting', () => {
    expect(toCsv([['a,b', 'say "hi"', 3, null]])).toBe('\uFEFF"a,b","say ""hi""",3,\r\n')
  })

  it('stops spreadsheet formulas from running when the export is opened', () => {
    expect(toCsv([['=HYPERLINK("http://evil")', '+1', '-2', '@SUM(A1)', 'normal']])).toBe('\uFEFF"\'=HYPERLINK(""http://evil"")",\'+1,\'-2,\'@SUM(A1),normal\r\n')
  })
})

describe('matching columns', () => {
  it('guesses fields from common headers', () => {
    expect(['Full Name', 'E-mail', 'Mobile', 'Organisation', 'Tags', 'Comments', 'Favourite colour'].map((h) => guessField(h)))
      .toEqual(['name', 'email', 'phone', 'company', 'tags', 'notes', ''])
  })

  it('matches custom fields by their label', () => {
    expect(guessField('Usual order', [{ id: 'f1', label: 'Usual Order' }])).toBe('custom:f1')
  })

  it('splits and cleans tags', () => {
    expect(splitTags(' VIP, wholesale; vip |  ')).toEqual(['vip', 'wholesale'])
  })
})
