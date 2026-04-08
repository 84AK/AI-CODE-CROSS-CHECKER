import * as XLSX from 'xlsx';

/**
 * 엑셀 또는 CSV 파일에서 수강생 명단 및 상세 데이터를 추출합니다.
 */
export async function parseRosterFromExcel(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();

    reader.onload = async (e) => {
      try {
        const data = new Uint8Array(e.target.result);
        let jsonData = [];

        if (file.name.toLowerCase().endsWith('.csv')) {
          // CSV는 XLSX 없이 직접 파싱 (XLSX가 '2-3'을 날짜로 잘못 해석하는 문제 방지)
          const utf8Decoder = new TextDecoder('utf-8');
          let csvText = utf8Decoder.decode(data);
          const hasGarbage = /[\uFFFD]/.test(csvText);
          if (hasGarbage) {
            csvText = new TextDecoder('euc-kr').decode(data);
          }

          // BOM 제거
          if (csvText.charCodeAt(0) === 0xFEFF) csvText = csvText.slice(1);

          const lines = csvText.trim().split(/\r?\n/);
          const headers = lines[0].split(',').map(h => h.trim().replace(/^"(.*)"$/, '$1'));

          jsonData = lines.slice(1)
            .filter(line => line.trim() !== '')
            .map(line => {
              // 쉼표 분리 (간단 처리, 인용부호 내 쉼표는 추후 고도화)
              const values = line.split(',').map(v => v.trim().replace(/^"(.*)"$/, '$1'));
              const row = {};
              headers.forEach((h, i) => { row[h] = values[i] ?? ''; });
              return row;
            });
        } else {
          // Excel 파일 처리 (XLSX 사용)
          let workbook;
          workbook = XLSX.read(data, { type: 'array' });
          
          if (workbook.SheetNames.includes('Users') && workbook.SheetNames.includes('Progress')) {
            const usersSheet = XLSX.utils.sheet_to_json(workbook.Sheets['Users'], { defval: "", raw: false });
            const progressSheet = XLSX.utils.sheet_to_json(workbook.Sheets['Progress'], { defval: "", raw: false });
            
            const getNameFromRow = (row) => {
              const keys = Object.keys(row);
              const nameKey = keys.find(k => {
                const normalized = k.toLowerCase().replace(/[\s_]/g, '');
                return normalized === 'userid' || normalized === 'name' || normalized === '이름' || normalized === '성명' || normalized.includes('이름');
              }) || keys[0];
              return String(row[nameKey] || "").trim().normalize('NFC');
            };

            jsonData = usersSheet.map(userRow => {
              const userName = getNameFromRow(userRow);
              const progressRow = progressSheet.find(pr => getNameFromRow(pr) === userName) || {};
              return { ...userRow, ...progressRow };
            });
          } else {
            const firstSheetName = workbook.SheetNames[0];
            const worksheet = workbook.Sheets[firstSheetName];
            jsonData = XLSX.utils.sheet_to_json(worksheet, { defval: "", raw: false });
          }
        }

        const rosterData = jsonData.map(row => {
          // 이름 및 반(학급) 컬럼 찾기
          const keys = Object.keys(row);
          const nameKey = keys.find(k => {
            const normalized = k.toLowerCase().replace(/[\s_]/g, '');
            return normalized === 'userid' || normalized === 'name' || normalized === '이름' || normalized === '성명' || normalized.includes('이름');
          }) || keys[0];

          const classKey = keys.find(k => {
            const normalized = k.toLowerCase().replace(/[\s_]/g, '');
            return normalized === 'class' || normalized === '반' || normalized === '학급' || normalized === '소속' || normalized === '학반' || normalized === '학년반' || normalized.includes('반') || normalized.includes('class');
          });
          
          return {
            name: String(row[nameKey] || "").trim().normalize('NFC'),
            classGroup: classKey ? String(row[classKey] || "").trim() : "Unknown",
            rawRow: row // 모든 컬럼 데이터를 보관 (week1, week2 등 접근용)
          };
        }).filter(item => item.name !== "");

        if (rosterData.length === 0) {
          throw new Error('명단을 찾을 수 없습니다.');
        }

        resolve(rosterData);
      } catch (err) {
        reject(err);
      }
    };

    reader.onerror = () => reject(new Error('파일 읽기 실패'));
    reader.readAsArrayBuffer(file);
  });
}
