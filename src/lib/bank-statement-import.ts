export type ImportedBankLine = { direction: "CREDIT" | "DEBIT"; amount: string; occurredAt: string; description: string; reference?: string };
export type ImportFormat = "CSV" | "OFX";

function parseMoney(raw: string): string {
  let value = raw.trim().replace(/[\s\u00a0]/g, "").replace(/[^0-9,.-]/g, "");
  if (!value || !/^-?[0-9.,]+$/.test(value)) throw new Error("INVALID_AMOUNT");
  const comma = value.lastIndexOf(","); const dot = value.lastIndexOf(".");
  if (comma >= 0 && dot >= 0) value = comma > dot ? value.replace(/\./g, "").replace(",", ".") : value.replace(/,/g, "");
  else if (comma >= 0) value = value.replace(",", ".");
  if (!/^-?\d+(?:\.\d{1,2})?$/.test(value)) throw new Error("INVALID_AMOUNT");
  const amount = Math.abs(Number(value));
  if (!Number.isFinite(amount) || amount <= 0 || amount > 9_999_999_999) throw new Error("INVALID_AMOUNT");
  return amount.toFixed(2);
}
function parseDate(raw: string): string {
  const value = raw.trim();
  let date: Date;
  const compact = /^(\\d{4})(\\d{2})(\\d{2})$/.exec(value);
  const iso = /^(\\d{4})-(\\d{2})-(\\d{2})$/.exec(value);
  const parts = compact ?? iso;
  if (parts) {
    const year = Number(parts[1]), month = Number(parts[2]), day = Number(parts[3]);
    date = new Date(Date.UTC(year, month - 1, day, 12));
    // Date.UTC normalizes invalid calendar dates; reject them before importing.
    if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) {
      throw new Error("INVALID_DATE");
    }
  } else {
    date = new Date(value);
  }
  if (!Number.isFinite(date.getTime())) throw new Error("INVALID_DATE");
  return date.toISOString();
}
function splitCsvLine(line: string, delimiter: string): string[] {
  const cells: string[] = []; let cell = ""; let quoted = false;
  for (let i=0;i<line.length;i++) { const char=line[i]; if(char==='"'){if(quoted&&line[i+1]==='"'){cell+='"';i++;}else quoted=!quoted;} else if(char===delimiter&&!quoted){cells.push(cell.trim());cell="";}else cell+=char; }
  if(quoted) throw new Error("INVALID_CSV_QUOTES"); cells.push(cell.trim()); return cells;
}
function normalizeHeader(value: string): string { return value.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]/g,""); }
export function parseCsvBankStatement(content: string): ImportedBankLine[] {
  const lines=content.replace(/^\uFEFF/,"").split(/\r?\n/).filter(line=>line.trim());
  if(lines.length<2) throw new Error("CSV_HEADER_AND_ROWS_REQUIRED");
  const first=lines[0]; const delimiter=([";",",","\t"].map(d=>({d,n:splitCsvLine(first,d).length})).sort((a,b)=>b.n-a.n)[0]).d;
  const headers=splitCsvLine(first,delimiter).map(normalizeHeader); const find=(...names:string[])=>headers.findIndex(h=>names.includes(h));
  const dateIndex=find("date","transactiondate","bookingdate","posteddate","valuedate","dateoperation");
  const descIndex=find("description","memo","name","libelle","details","transactiondescription");
  const amountIndex=find("amount","montant","transactionamount");
  const debitIndex=find("debit","withdrawal","withdrawals","sortie"); const creditIndex=find("credit","deposit","deposits","entree");
  const directionIndex=find("direction","type","sens"); const referenceIndex=find("reference","ref","fitid","transactionid","id");
  if(dateIndex<0||descIndex<0||(amountIndex<0&&debitIndex<0&&creditIndex<0)) throw new Error("CSV_REQUIRED_COLUMNS_MISSING");
  const result:ImportedBankLine[]=[];
  for(const raw of lines.slice(1)){
    const cells=splitCsvLine(raw,delimiter); if(cells.every(v=>!v)) continue; const get=(i:number)=>i<0?"":(cells[i]??"");
    let direction:"CREDIT"|"DEBIT"; let amount:string;
    if(debitIndex>=0||creditIndex>=0){
      const debit=get(debitIndex).trim(), credit=get(creditIndex).trim();
      const debitAmount=debit?parseMoney(debit):"0.00"; const creditAmount=credit?parseMoney(credit):"0.00";
      if(Number(debitAmount)>0&&Number(creditAmount)>0) throw new Error("AMBIGUOUS_DEBIT_CREDIT");
      if(Number(debitAmount)>0){direction="DEBIT";amount=debitAmount;}
      else if(Number(creditAmount)>0){direction="CREDIT";amount=creditAmount;}
      else continue;
    }else{
      const rawAmount=get(amountIndex); amount=parseMoney(rawAmount); const explicit=normalizeHeader(get(directionIndex));
      direction=/^(debit|withdrawal|sortie|out|dr)$/.test(explicit)||rawAmount.trim().startsWith("-")?"DEBIT":"CREDIT";
    }
    const description=get(descIndex).slice(0,250)||"Opération bancaire importée";
    result.push({direction,amount,occurredAt:parseDate(get(dateIndex)),description,...(get(referenceIndex)?{reference:get(referenceIndex).slice(0,100)}:{})});
    if(result.length>1000) throw new Error("IMPORT_TOO_MANY_ROWS");
  }
  if(!result.length) throw new Error("NO_IMPORTABLE_ROWS"); return result;
}
function ofxTag(block:string,tag:string):string { const match=block.match(new RegExp("<"+tag+">\\s*([^<\\r\\n]+)","i")); return match?.[1]?.trim()??""; }
export function parseOfxBankStatement(content:string):ImportedBankLine[]{
  const blocks=content.match(/<STMTTRN\b[^>]*>[\s\S]*?(?=<STMTTRN\b|<\/BANKTRANLIST\b|<\/OFX\b|$)/gi)??[];
  if(!blocks.length) throw new Error("OFX_TRANSACTIONS_NOT_FOUND"); if(blocks.length>1000) throw new Error("IMPORT_TOO_MANY_ROWS");
  return blocks.map(block=>{const rawAmount=ofxTag(block,"TRNAMT"),numeric=Number(rawAmount);if(!rawAmount||!Number.isFinite(numeric)||numeric===0)throw new Error("INVALID_AMOUNT");
    const description=ofxTag(block,"NAME")||ofxTag(block,"MEMO")||"Opération bancaire importée",reference=ofxTag(block,"FITID");
    return {direction:numeric<0?"DEBIT":"CREDIT",amount:Math.abs(numeric).toFixed(2),occurredAt:parseDate(ofxTag(block,"DTPOSTED").slice(0,8)),description:description.slice(0,250),...(reference?{reference:reference.slice(0,100)}:{})};});
}
export function parseBankStatement(content:string,format:ImportFormat):ImportedBankLine[]{if(content.length>2_000_000)throw new Error("IMPORT_FILE_TOO_LARGE");return format==="CSV"?parseCsvBankStatement(content):parseOfxBankStatement(content);}
