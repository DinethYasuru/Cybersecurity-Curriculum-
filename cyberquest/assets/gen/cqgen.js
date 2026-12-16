/* CyberQuest Level 4 generators — fully client-side.
   Builds a per-student AES-128 (V4/R4, AESV2) encrypted PDF whose open password is the
   student's own nickname, and a dictionary of names that contains that nickname exactly once.
   Depends on: utils.js (strToBytes, concatBytes, bytesToHex), md5.js, rc4.js,
               pdf-auth.js (computeO_R234, computeKeyR234, computeU_R234, pdfObjectKey). */

function cqAsciiBytes(str) { return Uint8Array.from(str.split('').map(c => c.charCodeAt(0))); }

async function cqAesCbcPkcs7Encrypt(keyBytes, ivBytes, plaintext) {
  const key = await crypto.subtle.importKey('raw', keyBytes, { name: 'AES-CBC' }, false, ['encrypt']);
  return new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-CBC', iv: ivBytes }, key, plaintext));
}

/* Escape a string for a PDF literal (…) string. */
function cqEscPdf(s) { return String(s).replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)'); }

/* Build a one-page content stream from an array of {text, size, y} lines (x fixed at 72pt). */
function cqBuildContent(lines) {
  let s = '';
  for (const ln of lines) {
    s += 'BT /F1 ' + ln.size + ' Tf 72 ' + ln.y + ' Td (' + cqEscPdf(ln.text) + ') Tj ET\n';
  }
  return s;
}

/* Assemble a one-page PDF (objects 1-6) with the given encrypt dict + encrypted content. */
function cqAssemblePdf(encryptDict, contentCipher, idBytes) {
  const hex = (b) => '<' + bytesToHex(b) + '>';
  const objects = [
    cqAsciiBytes('<< /Type /Catalog /Pages 2 0 R >>'),
    cqAsciiBytes('<< /Type /Pages /Kids [3 0 R] /Count 1 >>'),
    cqAsciiBytes('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>'),
    cqAsciiBytes('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'),
    concatBytes(cqAsciiBytes('<< /Length ' + contentCipher.length + ' >>\nstream\n'), contentCipher, cqAsciiBytes('\nendstream')),
    cqAsciiBytes(encryptDict),
  ];
  const chunks = [cqAsciiBytes('%PDF-1.7\n')];
  let offset = chunks[0].length;
  const offsets = [];
  for (let i = 0; i < objects.length; i++) {
    offsets.push(offset);
    const header = cqAsciiBytes((i + 1) + ' 0 obj\n');
    const footer = cqAsciiBytes('\nendobj\n');
    chunks.push(header, objects[i], footer);
    offset += header.length + objects[i].length + footer.length;
  }
  const xrefOffset = offset;
  let xref = 'xref\n0 ' + (objects.length + 1) + '\n0000000000 65535 f \n';
  for (const off of offsets) xref += String(off).padStart(10, '0') + ' 00000 n \n';
  chunks.push(cqAsciiBytes(xref));
  chunks.push(cqAsciiBytes('trailer\n<< /Size ' + (objects.length + 1) + ' /Root 1 0 R /Encrypt 6 0 R /ID [' + hex(idBytes) + ' ' + hex(idBytes) + '] >>\nstartxref\n' + xrefOffset + '\n%%EOF'));
  return concatBytes(...chunks);
}

/* Make an AES-128 (V4/R4) encrypted PDF. Open password = userPassword. (Kept for tests.) */
async function cqMakeEncryptedPdf(userPassword, contentStr) {
  const keyLenBytes = 16, R = 4;
  const userPw = strToBytes(userPassword), ownerPw = strToBytes(userPassword);
  const idBytes = crypto.getRandomValues(new Uint8Array(16));
  const P = -4;
  const O = computeO_R234(ownerPw, userPw, keyLenBytes, R);
  const fileKey = computeKeyR234(userPw, O, P, idBytes, keyLenBytes, R, true);
  const U = computeU_R234(fileKey, idBytes, R);
  const contentPlain = cqAsciiBytes(contentStr);
  const iv = crypto.getRandomValues(new Uint8Array(16));
  const aesKey = pdfObjectKey(fileKey, 5, 0, true);
  const contentCipher = concatBytes(iv, await cqAesCbcPkcs7Encrypt(aesKey, iv, contentPlain));
  const hex = (b) => '<' + bytesToHex(b) + '>';
  const encryptDict = '<< /Filter /Standard /V 4 /R 4 /Length 128 /CF << /StdCF << /AuthEvent /DocOpen /CFM /AESV2 /Length 16 >> >> /StmF /StdCF /StrF /StdCF /O ' + hex(O) + ' /U ' + hex(U) + ' /P ' + P + ' /EncryptMetadata true >>';
  return cqAssemblePdf(encryptDict, contentCipher, idBytes);
}

/* Make an RC4-40 (V1/R2) encrypted PDF. Open password = userPassword.
   This is the one Q4 ships: weak old 40-bit PDF encryption, so a per-password
   check is ~15x faster than AES (no 50-round key hardening) and a big wordlist
   still cracks quickly across Web Workers. Opens in pdf.js and any PDF reader. */
async function cqMakeEncryptedPdfRC4(userPassword, contentStr) {
  const keyLenBytes = 5, R = 2;
  const userPw = strToBytes(userPassword), ownerPw = strToBytes(userPassword);
  const idBytes = crypto.getRandomValues(new Uint8Array(16));
  const P = -4;
  const O = computeO_R234(ownerPw, userPw, keyLenBytes, R);
  const fileKey = computeKeyR234(userPw, O, P, idBytes, keyLenBytes, R, true);
  const U = computeU_R234(fileKey, idBytes, R);
  const contentPlain = cqAsciiBytes(contentStr);
  const objKey = pdfObjectKey(fileKey, 5, 0, false);
  const contentCipher = rc4(objKey, contentPlain);
  const hex = (b) => '<' + bytesToHex(b) + '>';
  const encryptDict = '<< /Filter /Standard /V 1 /R 2 /Length 40 /O ' + hex(O) + ' /U ' + hex(U) + ' /P ' + P + ' >>';
  return cqAssemblePdf(encryptDict, contentCipher, idBytes);
}

/* The Level-4 PDF: contains the key word "Ethics" and instructions. */
function cqKeyPdfContent() {
  return cqBuildContent([
    { text: 'CyberQuest  -  Level 4', size: 22, y: 720 },
    { text: 'Well done. You cracked the file.', size: 14, y: 680 },
    { text: 'The key for Level 4 is:', size: 14, y: 640 },
    { text: 'Ethics', size: 34, y: 585 },
    { text: 'Copy this word exactly and paste it into CyberQuest', size: 13, y: 540 },
    { text: 'to unlock Level 5.', size: 13, y: 520 },
  ]);
}

/* ---- Dictionary of names (decoys) ---- */

var CQ_FIRST = ['Aaron','Abigail','Adam','Adrian','Aiden','Alan','Albert','Alex','Alice','Alicia','Amanda','Amara','Amber','Amelia','Amir','Andrea','Andrew','Angela','Anita','Anna','Anthony','Aria','Arjun','Arthur','Asha','Ashley','Austin','Ava','Avery','Ayaan','Barbara','Beatrice','Benjamin','Bianca','Blake','Brandon','Brian','Brianna','Brooke','Bruno','Caleb','Cameron','Carla','Carlos','Carmen','Caroline','Carter','Catherine','Cecilia','Charles','Charlotte','Chloe','Chris','Christina','Claire','Clara','Cole','Connor','Cora','Daniel','Daphne','David','Deepak','Deborah','Derek','Diana','Diego','Dinesh','Dominic','Dylan','Eden','Edward','Eleanor','Elena','Eli','Elijah','Elise','Ella','Ellie','Emily','Emma','Eric','Esther','Ethan','Eva','Evelyn','Ezra','Fabian','Farah','Felix','Fiona','Frank','Gabriel','Gabriela','Gavin','George','Georgia','Grace','Grant','Gregory','Hannah','Harper','Harry','Hassan','Hazel','Heather','Hector','Helen','Henry','Holly','Hugo','Ian','Imran','Irene','Isaac','Isabel','Isabella','Ivan','Ivy','Jack','Jackson','Jacob','Jade','James','Jamie','Jane','Jasmine','Jason','Javier','Jay','Jayden','Jennifer','Jeremy','Jessica','Joanna','John','Jonah','Jordan','Jose','Joseph','Joshua','Joy','Julia','Julian','Juliet','Justin','Kabir','Kai','Karen','Karim','Kate','Katherine','Kayla','Keira','Kelly','Kevin','Kiara','Kiran','Kyle','Laila','Lana','Laura','Lauren','Leah','Leo','Leon','Leona','Levi','Lewis','Liam','Lila','Lily','Lincoln','Linda','Lisa','Logan','Lola','Louis','Luca','Lucas','Lucy','Luis','Luke','Luna','Maya','Marcus','Maria','Marie','Mark','Martha','Martin','Mary','Mason','Matthew','Maximilian','Megan','Mehdi','Melanie','Melissa','Mia','Michael','Mila','Miles','Mohammed','Molly','Morgan','Muhammad','Nadia','Naomi','Natalie','Nathan','Neha','Nelson','Nicholas','Nicole','Nina','Noah','Noor','Nora','Oliver','Olivia','Omar','Oscar','Owen','Paige','Pamela','Patrick','Paul','Paula','Penelope','Peter','Philip','Phoebe','Priya','Quinn','Rachel','Rahul','Ramya','Raphael','Rebecca','Reza','Rhea','Ricardo','Richard','Riley','Rita','Robert','Robin','Roman','Rosa','Rose','Ruby','Rudra','Ryan','Sabrina','Sadia','Salma','Sam','Samantha','Samuel','Sana','Sandra','Sara','Sarah','Saul','Scarlett','Scott','Sean','Sebastian','Selena','Serena','Seth','Shan','Shane','Sharon','Shaun','Sienna','Silas','Simon','Sofia','Sophia','Sophie','Spencer','Stella','Stephen','Steven','Susan','Tara','Taylor','Teresa','Tessa','Theo','Theodore','Thomas','Tiffany','Timothy','Tobias','Tom','Tyler','Umar','Uma','Valentina','Vanessa','Veronica','Victor','Victoria','Vikram','Vincent','Violet','Vivian','Walter','Wesley','William','Willow','Xavier','Yara','Yasmin','Yusuf','Zachary','Zainab','Zara','Zoe','Zoya'];
var CQ_LAST = ['Abbott','Adams','Ahmed','Alexander','Ali','Allen','Anderson','Andrews','Armstrong','Bailey','Baker','Banks','Barnes','Bell','Bennett','Berry','Bishop','Black','Blake','Bradley','Brooks','Brown','Bryant','Burton','Butler','Campbell','Carter','Chan','Chandra','Chapman','Chen','Clark','Clarke','Cole','Coleman','Collins','Cook','Cooper','Cox','Cruz','Cunningham','Curtis','Dalton','Daniels','Das','Davidson','Davies','Davis','Dawson','Day','Dean','Diaz','Dixon','Donovan','Douglas','Doyle','Dunn','Edwards','Ellis','Evans','Farrell','Ferguson','Fernandez','Fernando','Fisher','Fleming','Fletcher','Flores','Ford','Foster','Fox','Francis','Franklin','Fraser','Freeman','Garcia','Gardner','George','Gibson','Gill','Gomez','Gonzalez','Gordon','Graham','Grant','Gray','Green','Griffin','Gupta','Hale','Hall','Hamilton','Harper','Harris','Harrison','Hart','Harvey','Hassan','Hawkins','Hayes','Henderson','Henry','Herrera','Hill','Holland','Holmes','Hopkins','Howard','Hughes','Hunt','Hunter','Hussain','Ibrahim','Jackson','Jacobs','James','Jayawardena','Jenkins','Jennings','Jimenez','Johnson','Johnston','Jones','Jordan','Joseph','Kaur','Kelly','Kennedy','Khan','King','Knight','Kumar','Lam','Lane','Lawrence','Lawson','Lee','Lewis','Lloyd','Long','Lopez','Lowe','Lucas','Lynch','Macdonald','Mahmood','Malik','Marsh','Marshall','Martin','Martinez','Mason','Matthews','May','Mccarthy','Mendis','Miller','Mills','Mitchell','Mohamed','Moore','Morales','Moreno','Morgan','Morris','Morrison','Murphy','Murray','Nair','Nelson','Newman','Nguyen','Nicholls','Norris','Oliver','Owen','Owens','Palmer','Park','Parker','Patel','Patterson','Payne','Pearce','Pearson','Perera','Perez','Perry','Peters','Phillips','Pierce','Porter','Powell','Price','Pryce','Quinn','Rahman','Ramirez','Ramos','Rana','Rao','Read','Reddy','Reed','Reyes','Reynolds','Rice','Richards','Richardson','Riley','Rivera','Roberts','Robertson','Robinson','Rodriguez','Rogers','Rose','Ross','Roy','Russell','Ryan','Salem','Sanchez','Sanders','Santos','Saunders','Scott','Shah','Sharma','Sharp','Shaw','Shetty','Silva','Simmons','Simpson','Singh','Sinha','Slater','Smith','Snyder','Soto','Spencer','Stevens','Stewart','Stone','Sullivan','Sutton','Tan','Taylor','Thomas','Thompson','Thomson','Torres','Tucker','Turner','Vargas','Vaughan','Verma','Wade','Walker','Wallace','Walsh','Walton','Wang','Ward','Warren','Watson','Watts','Weaver','Webb','Webster','Wells','West','Wheeler','White','Williams','Williamson','Willis','Wilson','Wong','Wood','Woods','Wright','Wu','Yadav','Yang','Yates','Young','Zhang'];

function cqRand(n) { return Math.floor(Math.random() * n); }

/* Build a dictionary of `total` names, containing `nickname` exactly once at a random position.
   The other names are distinct "First Last" decoys and never equal the nickname. */
function cqMakeDictionary(nickname, total) {
  total = total || 10001;
  const seen = new Set([nickname]);
  const names = [];
  let guard = 0, cap = total * 200;
  while (names.length < total - 1 && guard < cap) {
    guard++;
    const n = CQ_FIRST[cqRand(CQ_FIRST.length)] + ' ' + CQ_LAST[cqRand(CQ_LAST.length)];
    if (seen.has(n)) continue;
    seen.add(n);
    names.push(n);
  }
  const pos = cqRand(names.length + 1);
  names.splice(pos, 0, nickname);
  return names;
}

/* Build a dictionary of `total` lines as a text/plain Blob, one name per line, with the
   nickname at a random position. Built in chunks so a large list does not spike memory.
   Decoys are random "First Last" and need not be unique (only the nickname must match). */
function cqMakeDictionaryBlob(nickname, total) {
  total = total || 1000001;
  const nf = CQ_FIRST.length, nl = CQ_LAST.length;
  const nickPos = cqRand(total);
  const CH = 100000;
  const parts = [];
  let buf = [];
  for (let i = 0; i < total; i++) {
    buf.push(i === nickPos ? nickname : (CQ_FIRST[cqRand(nf)] + ' ' + CQ_LAST[cqRand(nl)]));
    if (buf.length >= CH) { parts.push(buf.join('\n') + '\n'); buf = []; }
  }
  if (buf.length) parts.push(buf.join('\n') + '\n');
  return new Blob(parts, { type: 'text/plain' });
}

if (typeof module !== 'undefined') {
  module.exports = { cqMakeEncryptedPdf, cqMakeEncryptedPdfRC4, cqKeyPdfContent, cqBuildContent, cqMakeDictionary, cqMakeDictionaryBlob, cqAsciiBytes };
}
