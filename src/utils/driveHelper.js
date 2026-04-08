import { normalizeName, isNameMatch, parseFileName } from './nameMapper';

/**
 * 구글 앱스 스크립트(GAS) 웹 앱으로부터 드라이브 파일 목록을 가져옵니다.
 * @param {string} gasUrl - 배포된 GAS 웹 앱 URL
 * @param {string} folderId - 탐색할 구글 드라이브 폴더 ID
 */
export async function fetchDriveFiles(gasUrl, folderId) {
  if (!gasUrl || !folderId) {
    throw new Error("GAS URL과 Folder ID가 필요합니다.");
  }

  try {
    // action=sync 명시 (명시하지 않아도 기본값이지만 안정성을 위해)
    const response = await fetch(`${gasUrl}?action=sync&folderId=${folderId}`, {
      method: 'GET',
      redirect: 'follow'
    });

    if (!response.ok) {
      throw new Error(`HTTP 에러! 상태: ${response.status}`);
    }

    const data = await response.json();
    if (!data.success) {
      throw new Error(data.error || "드라이브 탐색 중 오류가 발생했습니다.");
    }

    return data.files;
  } catch (err) {
    console.error("Drive Sync Error:", err);
    throw err;
  }
}

/**
 * GAS 프록시를 통해 파일의 실질적 데이터를 Base64로 가져옵니다. (CORS 우회)
 */
export async function fetchFileFromDrive(gasUrl, fileId) {
  if (!gasUrl || !fileId) {
    throw new Error("GAS URL과 File ID가 필요합니다.");
  }

  const response = await fetch(`${gasUrl}?action=getFile&fileId=${fileId}`, {
    method: 'GET',
    redirect: 'follow'
  });

  if (!response.ok) {
    throw new Error(`파일 데이터 수신 실패 (상태: ${response.status})`);
  }

  const data = await response.json();
  if (!data.success) {
    throw new Error(data.error || "파일 로드 중 오류가 발생했습니다.");
  }

  return data; // { name, mimeType, data (base64) }
}

/**
 * 드라이브 파일 목록과 로스터를 대조하여 제출 상태를 업데이트합니다.
 * @param {Array} roster - 현재 앱의 수강생 명단 (id, name, status 등 포함)
 * @param {Array} driveFiles - GAS에서 가져온 파일 목록
 * @param {string} selectedWeek - 현재 선택된 주차 (예: '1주차정답', 'POSE_Week1')
 */
export function syncRosterWithDrive(roster, driveFiles, selectedWeek) {
  if (!driveFiles || driveFiles.length === 0) return roster;

  // 선택된 주차에 'pose'가 포함되었는지 확인
  const isPoseTarget = selectedWeek.toLowerCase().includes('pose');
  
  // 주차 번호 추출 (예: '1주차', 'Pose_week1' -> '1')
  const weekNumMatch = selectedWeek.match(/\d+/);
  const weekNum = weekNumMatch ? weekNumMatch[0] : null;

  return roster.map(student => {
    // 1. 학생 이름으로 우선 필터링
    const matches = driveFiles.filter(f => isNameMatch(f.name, student.name));
    
    if (matches.length === 0) {
      return { ...student, status: 'none', driveFile: null, zipData: null };
    }

    // 2. 선택된 주차 및 타입(Pose 여부)에 엄격하게 맞는 파일들 찾기
    const matchingFiles = matches.filter(f => {
      const lowerPath = (f.path || '').toLowerCase();
      const lowerName = (f.name || '').toLowerCase();
      const isPoseFile = lowerPath.includes('pose') || lowerName.includes('pose');

      if (isPoseTarget && !isPoseFile) return false;
      if (!isPoseTarget && isPoseFile) return false;

      const searchTerms = [selectedWeek];
      if (weekNum) {
        searchTerms.push(`${weekNum}주차`, `week${weekNum}`, `w${weekNum}`, `_${weekNum}_`);
      }
      
      return searchTerms.some(term => 
        lowerPath.includes(term.toLowerCase()) || lowerName.includes(term.toLowerCase())
      );
    });

    // 3. 일치하는 파일이 여러 개일 경우 가장 최신 파일(lastUpdated 기준)을 선택
    const bestMatch = matchingFiles.length > 0 
      ? matchingFiles.sort((a, b) => new Date(b.lastUpdated) - new Date(a.lastUpdated))[0]
      : null;

    return { 
      ...student, 
      status: bestMatch ? 'submitted' : 'none', 
      driveFile: bestMatch || null,
      zipData: bestMatch ? student.zipData : null 
    };
  });
}
