"use strict";
(function(){
const encoder=new TextEncoder();
const crcTable=(()=>{const table=new Uint32Array(256);for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?0xedb88320^(c>>>1):c>>>1;table[n]=c>>>0;}return table;})();
function crc32(bytes){let c=0xffffffff;for(const b of bytes)c=crcTable[(c^b)&255]^(c>>>8);return (c^0xffffffff)>>>0;}
function zipStore(files){
  const chunks=[],central=[];let offset=0;
  const u16=v=>{const b=new Uint8Array(2);new DataView(b.buffer).setUint16(0,v,true);return b;};
  const u32=v=>{const b=new Uint8Array(4);new DataView(b.buffer).setUint32(0,v>>>0,true);return b;};
  for(const file of files){
    const name=encoder.encode(file.name),data=file.data instanceof Uint8Array?file.data:encoder.encode(String(file.data));
    const crc=crc32(data);
    const local=[u32(0x04034b50),u16(20),u16(0x0800),u16(0),u16(0),u16(0x21),u32(crc),u32(data.length),u32(data.length),u16(name.length),u16(0),name,data];
    chunks.push(...local);
    central.push(u32(0x02014b50),u16(20),u16(20),u16(0x0800),u16(0),u16(0),u16(0x21),u32(crc),u32(data.length),u32(data.length),u16(name.length),u16(0),u16(0),u16(0),u16(0),u32(0),u32(offset),name);
    offset+=local.reduce((sum,part)=>sum+part.length,0);
  }
  const centralSize=central.reduce((sum,part)=>sum+part.length,0);
  chunks.push(...central,u32(0x06054b50),u16(0),u16(0),u16(files.length),u16(files.length),u32(centralSize),u32(offset),u16(0));
  const out=new Uint8Array(chunks.reduce((sum,part)=>sum+part.length,0));
  let pos=0;for(const chunk of chunks){out.set(chunk,pos);pos+=chunk.length;}
  return out;
}
const escXml=value=>String(value??"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&apos;");
const safeText=value=>{const s=String(value??"");return /^[=+\-@\t\r]/.test(s)?"'"+s:s;};
const colName=index=>{let n=index+1,s="";while(n){const r=(n-1)%26;s=String.fromCharCode(65+r)+s;n=Math.floor((n-1)/26);}return s;};
const cellRef=(col,row)=>colName(col)+(row+1);
const sheetRef=name=>"'"+String(name).replace(/'/g,"''")+"'";
function safeSheetName(value,fallback,used){
  const clean=v=>String(v||"")
    .replace(/[\u0000-\u001f\u007f\[\]:*?/\\]/g," ")
    .replace(/\s+/g," ").trim()
    .replace(/^'+|'+$/g,"").trim()
    .slice(0,31).replace(/^'+|'+$/g,"").trim();
  let name=clean(value)||clean(fallback)||"Sheet";
  if(name.toLowerCase()==="history")name="History 2";
  const base=name;let suffix=2;
  while(used.has(name.toLowerCase())){
    const tail=" "+suffix++;
    name=(base.slice(0,31-tail.length).replace(/^'+|'+$/g,"").trim()+tail).slice(0,31);
    if(name.toLowerCase()==="history")name="History 2";
  }
  used.add(name.toLowerCase());return name;
}
function displayDate(value){
  const s=String(value||"");
  const m=s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if(m)return m[3]+"/"+m[2]+"/"+m[1];
  const d=new Date(s);
  return isNaN(d)?s:String(d.getDate()).padStart(2,"0")+"/"+String(d.getMonth()+1).padStart(2,"0")+"/"+d.getFullYear();
}
function cellXml(cell,col,row,sharedStrings){
  if(!cell)return "";
  const ref=cellRef(col,row),style=cell.style?` s="${cell.style}"`:"";
  if(cell.formula)return `<c r="${ref}"${style}><f>${escXml(cell.formula)}</f><v>${Number(cell.value||0)}</v></c>`;
  if(typeof cell.value==="number")return `<c r="${ref}"${style}><v>${cell.value}</v></c>`;
  return `<c r="${ref}" t="s"${style}><v>${sharedStrings.get(safeText(cell.value))}</v></c>`;
}
function sheetXml(sheet,lang,hasLogo,index,sharedStrings){
  const rows=sheet.rows.map((row,rowIndex)=>`<row r="${rowIndex+1}"${row.height?` ht="${row.height}" customHeight="1"`:""}>${row.cells.map((cell,col)=>cellXml(cell,col,rowIndex,sharedStrings)).join("")}</row>`).join("");
  const merges=sheet.merges&&sheet.merges.length?`<mergeCells count="${sheet.merges.length}">${sheet.merges.map(ref=>`<mergeCell ref="${ref}"/>`).join("")}</mergeCells>`:"";
  const cols=sheet.widths.map((width,colIndex)=>`<col min="${colIndex+1}" max="${colIndex+1}" width="${width}" customWidth="1"/>`).join("");
  const dimension=`A1:${colName(sheet.widths.length-1)}${sheet.rows.length}`;
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><dimension ref="${dimension}"/>
<sheetViews><sheetView workbookViewId="0" showGridLines="1" tabSelected="${index===0?1:0}"${lang==="ar"?' rightToLeft="1"':""}><selection activeCell="A1" sqref="A1"/></sheetView></sheetViews>
<sheetFormatPr defaultRowHeight="18"/><cols>${cols}</cols><sheetData>${rows}</sheetData>${merges}
<printOptions horizontalCentered="1"/><pageMargins left="0.35" right="0.35" top="0.45" bottom="0.45" header="0.2" footer="0.2"/>
<pageSetup orientation="landscape" fitToWidth="1" fitToHeight="0"/>
${hasLogo?'<drawing r:id="rId1"/>':""}</worksheet>`;
}
function drawingXml(colIndex){
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">
<xdr:oneCellAnchor><xdr:from><xdr:col>${colIndex}</xdr:col><xdr:colOff>47625</xdr:colOff><xdr:row>0</xdr:row><xdr:rowOff>47625</xdr:rowOff></xdr:from>
<xdr:ext cx="685800" cy="685800"/><xdr:pic><xdr:nvPicPr><xdr:cNvPr id="2" name="Band logo"/><xdr:cNvPicPr/></xdr:nvPicPr>
<xdr:blipFill><a:blip xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" r:embed="rId1"/><a:stretch><a:fillRect/></a:stretch></xdr:blipFill>
<xdr:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="685800" cy="685800"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></xdr:spPr></xdr:pic><xdr:clientData/></xdr:oneCellAnchor></xdr:wsDr>`;
}
function stylesXml(lang){
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<numFmts count="1"><numFmt numFmtId="164" formatCode="#,##0.00"/></numFmts>
<fonts count="5">
<font><sz val="11"/><name val="Calibri"/></font>
<font><b/><sz val="18"/><color rgb="FF0F5C4D"/><name val="Calibri"/></font>
<font><sz val="11"/><color rgb="FF44524E"/><name val="Calibri"/></font>
<font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>
<font><b/><sz val="12"/><color rgb="FF0F5C4D"/><name val="Calibri"/></font>
</fonts>
<fills count="5">
<fill><patternFill patternType="none"/></fill>
<fill><patternFill patternType="gray125"/></fill>
<fill><patternFill patternType="solid"><fgColor rgb="FF0F5C4D"/><bgColor rgb="FF0F5C4D"/></patternFill></fill>
<fill><patternFill patternType="solid"><fgColor rgb="FFF3E7C8"/><bgColor rgb="FFF3E7C8"/></patternFill></fill>
<fill><patternFill patternType="solid"><fgColor rgb="FFE8F2EF"/><bgColor rgb="FFE8F2EF"/></patternFill></fill>
</fills>
<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border>
<border><left style="thin"><color rgb="FFDCE3E0"/></left><right style="thin"><color rgb="FFDCE3E0"/></right><top style="thin"><color rgb="FFDCE3E0"/></top><bottom style="thin"><color rgb="FFDCE3E0"/></bottom><diagonal/></border></borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="10">
<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1"><alignment vertical="center" wrapText="1" readingOrder="${lang==="ar"?2:1}"/></xf>
<xf numFmtId="0" fontId="1" fillId="4" borderId="0" xfId="0" applyFont="1" applyFill="1"><alignment vertical="center" readingOrder="${lang==="ar"?2:1}"/></xf>
<xf numFmtId="0" fontId="2" fillId="4" borderId="0" xfId="0" applyFont="1" applyFill="1"><alignment vertical="center" readingOrder="${lang==="ar"?2:1}"/></xf>
<xf numFmtId="0" fontId="3" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1"><alignment horizontal="center" vertical="center" wrapText="1" readingOrder="${lang==="ar"?2:1}"/></xf>
<xf numFmtId="164" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1"><alignment vertical="center" readingOrder="${lang==="ar"?2:1}"/></xf>
<xf numFmtId="0" fontId="4" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1"><alignment vertical="center" readingOrder="${lang==="ar"?2:1}"/></xf>
<xf numFmtId="164" fontId="4" fillId="3" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1"><alignment vertical="center" readingOrder="${lang==="ar"?2:1}"/></xf>
<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1"><alignment vertical="center" wrapText="1" readingOrder="${lang==="ar"?2:1}"/></xf>
<xf numFmtId="0" fontId="4" fillId="4" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1"><alignment vertical="center" readingOrder="${lang==="ar"?2:1}"/></xf>
<xf numFmtId="164" fontId="4" fillId="4" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1"><alignment vertical="center" readingOrder="${lang==="ar"?2:1}"/></xf>
</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;
}
function buildBandXlsx(input){
  const lang=input&&input.lang==="en"?"en":"ar";
  const L=lang==="en"?{
    summary:"Summary",advance:"Advance",uncategorized:"No category",title:"Band — Account statement",
    account:"Account",printDate:"Print date",received:"Total received",expenses:"Total expenses",remaining:"Remaining",
    category:"Category",total:"Total",count:"Transactions",date:"Date",type:"Type",description:"Description",note:"Note",
    amount:"Amount",balance:"Balance after transaction",cash:"Cash received",expense:"Expense",categoryTotal:"Category total",
    accountSummary:"Account summary",categorySummary:"Category summary",noTransactions:"No transactions in this category",noCash:"No cash received transactions",noCategories:"No categories yet"
  }:{
    summary:"ملخص",advance:"العهدة",uncategorized:"بدون بند",title:"بند Band — كشف حساب",
    account:"الحساب",printDate:"تاريخ الطباعة",received:"إجمالي المستلم",expenses:"إجمالي المصروفات",remaining:"المتبقي",
    category:"البند",total:"الإجمالي",count:"عدد الحركات",date:"التاريخ",type:"النوع",description:"الوصف",note:"ملاحظة",
    amount:"المبلغ",balance:"الرصيد بعد الحركة",cash:"نقدية مستلمة",expense:"مصروف",categoryTotal:"إجمالي البند",
    accountSummary:"ملخص الحساب",categorySummary:"ملخص البنود",noTransactions:"لا توجد حركات في هذا البند",noCash:"لا توجد حركات نقدية مستلمة",noCategories:"لا توجد بنود بعد"
  };
  const personName=String(input&&input.personName||"");
  const printDate=displayDate(input&&input.printDate||new Date().toISOString());
  const categories=Array.isArray(input&&input.categories)?input.categories:[];
  const transactions=[...(Array.isArray(input&&input.transactions)?input.transactions:[])]
    .sort((a,b)=>new Date(a.occurred_at)-new Date(b.occurred_at)||Number(a.seq||0)-Number(b.seq||0));
  const used=new Set();
  const summaryName=safeSheetName(L.summary,L.summary,used);
  const advanceName=safeSheetName(L.advance,L.advance,used);
  const categorySheets=categories.map(category=>({
    id:category.id,name:String(category.name||L.category),
    sheetName:safeSheetName(category.name,L.category,used),
    rows:transactions.filter(t=>t.tx_type==="expense"&&t.category_id===category.id)
  }));
  const uncategorized=transactions.filter(t=>t.tx_type==="expense"&&!t.category_id);
  if(uncategorized.length)categorySheets.push({
    id:null,name:L.uncategorized,sheetName:safeSheetName(L.uncategorized,L.uncategorized,used),rows:uncategorized
  });
  const cashRows=transactions.filter(t=>t.tx_type==="cash_in");
  const money=minor=>Number(minor||0)/100;
  const sumRows=rows=>rows.reduce((sum,t)=>sum+money(t.amount_minor),0);
  const received=sumRows(cashRows);
  const categoryTotals=categorySheets.map(sheet=>sumRows(sheet.rows));
  const expenses=categoryTotals.reduce((sum,value)=>sum+value,0);
  const remaining=received-expenses;
  const brandRows=lastCol=>[
    {height:42,cells:[{value:L.title,style:1}]},
    {height:24,cells:[{value:`${L.account}: ${personName} · ${L.printDate}: ${printDate}`,style:2}]}
  ];
  const merges=lastCol=>["A1:"+colName(lastCol)+"1","A2:"+colName(lastCol)+"2"];
  const advanceTotalRow=5+Math.max(1,cashRows.length);
  const advanceSheet={
    name:advanceName,widths:[16,20,34,24,18,20],merges:[...merges(5),...(cashRows.length?[]:["A5:F5"])],
    rows:[
      ...brandRows(5),
      {height:24,cells:[
        {value:L.received,style:8},{value:received,formula:`E${advanceTotalRow}`,style:9},
        {value:L.expenses,style:8},{value:expenses,formula:`${sheetRef(summaryName)}!B5`,style:9},
        {value:L.remaining,style:8},{value:remaining,formula:`${sheetRef(summaryName)}!B6`,style:9}
      ]},
      {height:24,cells:[L.date,L.type,L.description,L.note,L.amount,L.balance].map(value=>({value,style:3}))},
      ...(cashRows.length?cashRows.map((t,index)=>{
        const row=5+index;
        const balance=cashRows.slice(0,index+1).reduce((sum,x)=>sum+money(x.amount_minor),0);
        return {cells:[
          {value:displayDate(t.occurred_at),style:7},{value:L.cash,style:7},
          {value:t.description||"",style:7},{value:t.notes||"",style:7},
          {value:money(t.amount_minor),style:4},
          {value:balance,formula:index?`F${row-1}+E${row}`:`E${row}`,style:4}
        ]};
      }):[{height:24,cells:[{value:L.noCash,style:7}]}]),
      {height:24,cells:[null,null,null,{value:L.total,style:5},
        {value:received,formula:cashRows.length?`SUM(E5:E${advanceTotalRow-1})`:"0",style:6},null]}
    ]
  };
  const builtCategorySheets=categorySheets.map((sheet,index)=>{
    const totalRow=5+Math.max(1,sheet.rows.length);
    sheet.totalRow=totalRow;sheet.total=categoryTotals[index];
    return {
      name:sheet.sheetName,widths:[16,38,28,20],merges:[...merges(3),...(sheet.rows.length?[]:["A5:D5"])],
      rows:[
        ...brandRows(3),
        {height:24,cells:[{value:L.categoryTotal,style:8},{value:sheet.total,formula:`D${totalRow}`,style:9},{value:L.count,style:8},{value:sheet.rows.length,style:8}]},
        {height:24,cells:[L.date,L.description,L.note,L.amount].map(value=>({value,style:3}))},
        ...(sheet.rows.length?sheet.rows.map(t=>({cells:[
          {value:displayDate(t.occurred_at),style:7},{value:t.description||"",style:7},
          {value:t.notes||"",style:7},{value:money(t.amount_minor),style:4}
        ]})):[{height:24,cells:[{value:L.noTransactions,style:7}]}]),
        {height:24,cells:[null,null,{value:L.total,style:5},
          {value:sheet.total,formula:sheet.rows.length?`SUM(D5:D${totalRow-1})`:"0",style:6}]}
      ]
    };
  });
  const expenseFormula=categorySheets.length
    ? categorySheets.map(sheet=>`${sheetRef(sheet.sheetName)}!D${sheet.totalRow}`).join("+")
    : "0";
  const summarySheet={
    name:summaryName,widths:[34,22,18,18,18,18],merges:[...merges(5),"A3:F3","A7:F7",...(categorySheets.length?[]:["A9:F9"])],
    rows:[
      ...brandRows(5),
      {height:24,cells:[{value:L.accountSummary,style:8}]},
      {height:24,cells:[{value:L.received,style:8},{value:received,formula:`${sheetRef(advanceName)}!E${advanceTotalRow}`,style:9}]},
      {height:24,cells:[{value:L.expenses,style:8},{value:expenses,formula:expenseFormula,style:9}]},
      {height:24,cells:[{value:L.remaining,style:5},{value:remaining,formula:"B4-B5",style:6}]},
      {height:24,cells:[{value:L.categorySummary,style:8}]},
      {height:24,cells:[L.category,L.total,L.count].map(value=>({value,style:3}))},
      ...(categorySheets.length?categorySheets.map(sheet=>({cells:[
        {value:sheet.name,style:7},
        {value:sheet.total,formula:`${sheetRef(sheet.sheetName)}!D${sheet.totalRow}`,style:4},
        {value:sheet.rows.length,style:7}
      ]})):[{height:24,cells:[{value:L.noCategories,style:7}]}]),
      {height:24,cells:[
        {value:L.expenses,style:5},
        {value:expenses,formula:categorySheets.length?`SUM(B9:B${8+categorySheets.length})`:"0",style:6},
        {value:categorySheets.reduce((sum,sheet)=>sum+sheet.rows.length,0),style:5}
      ]}
    ]
  };
  const sheets=[summarySheet,advanceSheet,...builtCategorySheets];
  const logoBytes=input&&input.logoBytes instanceof Uint8Array&&input.logoBytes.length?input.logoBytes:null;
  const sharedStrings=new Map();let sharedStringCount=0;
  for(const sheet of sheets)for(const row of sheet.rows)for(const cell of row.cells){
    if(!cell||cell.formula||typeof cell.value==="number")continue;
    const value=safeText(cell.value);sharedStringCount++;
    if(!sharedStrings.has(value))sharedStrings.set(value,sharedStrings.size);
  }
  const files=[];
  files.push({name:"[Content_Types].xml",data:`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
<Default Extension="xml" ContentType="application/xml"/>
${logoBytes?'<Default Extension="png" ContentType="image/png"/>':""}
<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
<Override PartName="/xl/sharedStrings.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sharedStrings+xml"/>
${sheets.map((sheet,index)=>`<Override PartName="/xl/worksheets/sheet${index+1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("")}
${logoBytes?sheets.map((sheet,index)=>`<Override PartName="/xl/drawings/drawing${index+1}.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/>`).join(""):""}
</Types>`});
  files.push({name:"_rels/.rels",data:`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`});
  files.push({name:"xl/workbook.xml",data:`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
<workbookPr/><bookViews><workbookView xWindow="0" yWindow="0" windowWidth="18000" windowHeight="9000" activeTab="0" firstSheet="0"/></bookViews>
<sheets>${sheets.map((sheet,index)=>`<sheet name="${escXml(sheet.name)}" sheetId="${index+1}" state="visible" r:id="rId${index+1}"/>`).join("")}</sheets>
<calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>`});
  files.push({name:"xl/_rels/workbook.xml.rels",data:`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
${sheets.map((sheet,index)=>`<Relationship Id="rId${index+1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${index+1}.xml"/>`).join("")}
<Relationship Id="rId${sheets.length+1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
<Relationship Id="rId${sheets.length+2}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/sharedStrings" Target="sharedStrings.xml"/>
</Relationships>`});
  files.push({name:"xl/styles.xml",data:stylesXml(lang)});
  files.push({name:"xl/sharedStrings.xml",data:`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" count="${sharedStringCount}" uniqueCount="${sharedStrings.size}">${[...sharedStrings.keys()].map(value=>`<si><t xml:space="preserve">${escXml(value)}</t></si>`).join("")}</sst>`});
  sheets.forEach((sheet,index)=>{
    files.push({name:`xl/worksheets/sheet${index+1}.xml`,data:sheetXml(sheet,lang,!!logoBytes,index,sharedStrings)});
    if(logoBytes){
      files.push({name:`xl/worksheets/_rels/sheet${index+1}.xml.rels`,data:`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/drawing" Target="../drawings/drawing${index+1}.xml"/>
</Relationships>`});
      files.push({name:`xl/drawings/drawing${index+1}.xml`,data:drawingXml(sheet.widths.length-1)});
      files.push({name:`xl/drawings/_rels/drawing${index+1}.xml.rels`,data:`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/logo.png"/>
</Relationships>`});
    }
  });
  if(logoBytes)files.push({name:"xl/media/logo.png",data:logoBytes});
  return zipStore(files);
}

function buildBandRowsXlsx(input){
  const lang=input&&input.lang==="en"?"en":"ar";
  const used=new Set();
  const sheet={
    name:safeSheetName(input&&input.sheetName,"Sheet",used),
    widths:Array.isArray(input&&input.widths)&&input.widths.length?input.widths:(input.headers||[]).map(()=>20),
    rows:[
      {height:24,cells:(input.headers||[]).map(value=>({value,style:3}))},
      ...(input.rows||[]).map(row=>({cells:row.map(value=>({value,style:typeof value==="number"?4:7}))}))
    ]
  };
  const sheets=[sheet],sharedStrings=new Map();let sharedStringCount=0;
  for(const row of sheet.rows)for(const cell of row.cells){
    if(!cell||typeof cell.value==="number")continue;
    const value=safeText(cell.value);sharedStringCount++;
    if(!sharedStrings.has(value))sharedStrings.set(value,sharedStrings.size);
  }
  const files=[
    {name:"[Content_Types].xml",data:`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/><Override PartName="/xl/sharedStrings.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sharedStrings+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>`},
    {name:"_rels/.rels",data:`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`},
    {name:"xl/workbook.xml",data:`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><bookViews><workbookView activeTab="0"/></bookViews><sheets><sheet name="${escXml(sheet.name)}" sheetId="1" state="visible" r:id="rId1"/></sheets></workbook>`},
    {name:"xl/_rels/workbook.xml.rels",data:`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/><Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/sharedStrings" Target="sharedStrings.xml"/></Relationships>`},
    {name:"xl/styles.xml",data:stylesXml(lang)},
    {name:"xl/sharedStrings.xml",data:`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" count="${sharedStringCount}" uniqueCount="${sharedStrings.size}">${[...sharedStrings.keys()].map(value=>`<si><t xml:space="preserve">${escXml(value)}</t></si>`).join("")}</sst>`},
    {name:"xl/worksheets/sheet1.xml",data:sheetXml(sheet,lang,false,0,sharedStrings)}
  ];
  return zipStore(files);
}
const api={buildBandXlsx,buildBandRowsXlsx,safeSheetName};
if(typeof module!=="undefined"&&module.exports)module.exports=api;
if(typeof window!=="undefined")window.BandXlsx=api;
})();
