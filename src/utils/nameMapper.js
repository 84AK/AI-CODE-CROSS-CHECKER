/**
 * 학생 이름 매핑 및 정규화 유틸리티
 */

// 특수 케이스 이름 매핑 테이블 (영문 -> 한글 별칭)
export const NAME_MAP = {
  'ALEXEY': ['알렉스', 'ALEXEY', 'alexey', 'alex'],
  '김호근': ['김호', '김호근'],
  '강정환': ['강정환', '강정한'], // 2학년 6반 수정
  '최제욱': ['최제욱', '최재욱'], // 2학년 6반 수정 (추가)
  '전세움': ['전세움', '전세웅'], // 2학년 6반 수정
  '최보석': ['최보석', '최보식'], // 2학년 3반 수정
  '안수한': ['안수한', '인수한'], // 2학년 4반 수정
  '김찬': ['김찬', '김신'],     // 2학년 7반 수정
  // 추가적인 매핑이 필요할 경우 여기에 추가
};

/**
 * 제출된 파일명이나 입력값에서 이름을 추출하고 정규화합니다.
 */
export function normalizeName(name) {
  if (!name) return "";
  // NFC 정규화 및 공백 제거, 소문자화
  return name.normalize('NFC').replace(/\s+/g, '').toLowerCase();
}

/**
 * 로스터의 이름과 제출된 이름을 비교하여 일치 여부를 판단합니다.
 * @param {string} submittedName - 제출된 파일 등에서 추출한 이름
 * @param {string} rosterName - 엑셀/명단상의 이름
 * @returns {boolean}
 */
export function isNameMatch(submittedName, rosterName) {
  const sName = normalizeName(submittedName);
  const rName = normalizeName(rosterName);

  if (!sName || !rName) return false;

  // 1. 완전 일치
  if (sName === rName) return true;

  // 2. 매핑 테이블 확인 (영문 이름 대응)
  for (const [official, aliases] of Object.entries(NAME_MAP)) {
    const normOfficial = normalizeName(official);
    if (rName === normOfficial) {
      // 로스터 이름이 official인 경우, aliases 중 하나라도 sName에 포함되면 일치
      return aliases.some(alias => normalizeName(alias) === sName || sName.includes(normalizeName(alias)));
    }
  }

  // 3. 부분 일치 (예: '홍길동' 이 명단에 있고 파일명이 '2-3_홍길동.zip' 인 경우)
  if (sName.includes(rName) || rName.includes(sName)) {
    return true;
  }

  return false;
}

/**
 * 파일명에서 [주차]_[학급]_[이름] 형식을 파싱합니다.
 * 형식 예: "1주차_2학년3반_강이안.zip" 또는 "POSE_week1_2-4_고강솔.txt"
 */
export function parseFileName(fileName) {
  const nameOnly = fileName.split('.')[0]; // 확장자 제거
  const parts = nameOnly.split('_');
  
  if (parts.length >= 3) {
    return {
      week: parts[0],
      classGroup: parts[1],
      studentName: parts[2]
    };
  }
  
  // 형식이 맞지 않으면 전체 파일명을 이름 후보로 반환
  return {
    week: null,
    classGroup: null,
    studentName: nameOnly
  };
}
