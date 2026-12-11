import { describe, expect, it } from "vitest";
import { parseBankStatement, parseCsvBankStatement, parseOfxBankStatement } from "./bank-statement-import";
describe("bank statement import",()=>{
 it("parses quoted CSV values and decimal comma",()=>{
  const rows=parseCsvBankStatement('Date;Description;Amount;Reference\n2026-12-01;"Don, campagne";1.234,50;REF-1\n2026-12-02;Frais;-25,00;REF-2');
  expect(rows).toEqual([{direction:"CREDIT",amount:"1234.50",occurredAt:"2026-12-01T12:00:00.000Z",description:"Don, campagne",reference:"REF-1"},{direction:"DEBIT",amount:"25.00",occurredAt:"2026-12-02T12:00:00.000Z",description:"Frais",reference:"REF-2"}]);
 });
 it("supports separate debit and credit columns",()=>{
  const rows=parseCsvBankStatement("date,description,debit,credit\n2026-12-01,Sortie,20.00,\n2026-12-02,Entrée,,50.00");
  expect(rows.map(r=>[r.direction,r.amount])).toEqual([["DEBIT","20.00"],["CREDIT","50.00"]]);
 });
 it("supports French decimal-comma values in debit and credit columns",()=>{
  const rows=parseCsvBankStatement("date;description;debit;credit\n2026-12-01;Sortie;1.234,50;\n2026-12-02;Entrée;;2.500,75");
  expect(rows.map(r=>[r.direction,r.amount])).toEqual([["DEBIT","1234.50"],["CREDIT","2500.75"]]);
 });
 it("parses OFX transactions and FITID",()=>{
  const rows=parseOfxBankStatement('<OFX><STMTTRN><TRNTYPE>DEBIT<DTPOSTED>20261203120000<TRNAMT>-45.25<FITID>TX-1<NAME>Bank fee</STMTTRN><STMTTRN><TRNTYPE>CREDIT<DTPOSTED>20261204120000<TRNAMT>100.00<FITID>TX-2<MEMO>Donation</STMTTRN></OFX>');
  expect(rows.map(r=>[r.direction,r.amount,r.reference])).toEqual([["DEBIT","45.25","TX-1"],["CREDIT","100.00","TX-2"]]);
 });
 it("parses common OFX SGML transactions without closing STMTTRN tags",()=>{
  const rows=parseOfxBankStatement("<OFX><BANKTRANLIST><STMTTRN><TRNTYPE>DEBIT<DTPOSTED>20261203120000<TRNAMT>-45.25<FITID>TX-1<NAME>Bank fee<STMTTRN><TRNTYPE>CREDIT<DTPOSTED>20261204120000<TRNAMT>100.00<FITID>TX-2<MEMO>Donation</BANKTRANLIST></OFX>");
  expect(rows.map(r=>[r.direction,r.amount,r.reference])).toEqual([["DEBIT","45.25","TX-1"],["CREDIT","100.00","TX-2"]]);
 });
 it("rejects impossible calendar dates and accepts leap days",()=>{
  expect(()=>parseCsvBankStatement("date,description,amount\\n2026-02-31,Invalid,10.00")).toThrow("INVALID_DATE");
  expect(()=>parseCsvBankStatement("date,description,amount\\n2026-13-01,Invalid,10.00")).toThrow("INVALID_DATE");
  expect(parseCsvBankStatement("date,description,amount\\n2024-02-29,Leap day,10.00")[0].occurredAt).toBe("2024-02-29T12:00:00.000Z");
  expect(()=>parseOfxBankStatement("<OFX><STMTTRN><DTPOSTED>20260231120000<TRNAMT>10.00<NAME>Invalid</STMTTRN></OFX>")).toThrow("INVALID_DATE");
 });
 it("rejects invalid and oversized imports",()=>{
  expect(()=>parseBankStatement("date,description\n2026-01-01,x","CSV")).toThrow("CSV_REQUIRED_COLUMNS_MISSING");
  expect(()=>parseBankStatement("x".repeat(2_000_001),"OFX")).toThrow("IMPORT_FILE_TOO_LARGE");
 });
});
