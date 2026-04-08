/**
 * 구글 드라이브 과제 제출물 재귀 탐색기 v1.2 (Proxy 지원형)
 * 1. action=sync : 폴더 구조를 재귀 탐색하여 목록 반환
 * 2. action=getFile : 특정 파일의 데이터를 Base64로 직렬화하여 반환 (CORS 우회)
 */

function doGet(e) {
  try {
    const action = e.parameter.action || 'sync';

    // [Action 1] 파일 데이터 가져오기 (CORS 우회용 프록시)
    if (action === 'getFile') {
      const fileId = e.parameter.fileId;
      if (!fileId) throw new Error("fileId 파라미터가 누락되었습니다.");
      
      const file = DriveApp.getFileById(fileId);
      const blob = file.getBlob();
      const base64Data = Utilities.base64Encode(blob.getBytes());
      
      return createJsonResponse({
        success: true,
        name: file.getName(),
        mimeType: blob.getContentType(),
        data: base64Data
      });
    }

    // [Action 2] 폴더 동기화 (기본값)
    const folderId = e.parameter.folderId;
    const result = {
      success: false,
      files: [],
      error: ""
    };

    if (!folderId) {
      result.error = "folderId 파라미터가 필요합니다. 설정에서 Folder ID를 입력했는지 확인해 주세요.";
      return createJsonResponse(result);
    }

    const rootFolder = DriveApp.getFolderById(folderId);
    if (!rootFolder) {
      throw new Error("폴더를 찾을 수 없습니다. ID가 정확한지 확인해 주세요.");
    }

    traverseFolders(rootFolder, "", result.files);
    result.success = true;
    return createJsonResponse(result);

  } catch (err) {
    return createJsonResponse({
      success: false,
      files: [],
      error: "GAS 실행 오류: " + err.toString()
    });
  }
}

/**
 * 재귀적으로 폴더를 탐색하며 파일을 수집합니다.
 */
function traverseFolders(folder, currentPath, fileList) {
  const folderName = folder.getName();
  const newPath = currentPath ? currentPath + " > " + folderName : folderName;

  const files = folder.getFiles();
  while (files.hasNext()) {
    const file = files.next();
    fileList.push({
      name: file.getName(),
      id: file.getId(),
      url: file.getDownloadUrl(),
      previewUrl: file.getUrl(),
      path: newPath,
      mimeType: file.getMimeType(), // MimeType 추가
      lastUpdated: file.getLastUpdated().toISOString()
    });
  }

  const subFolders = folder.getFolders();
  while (subFolders.hasNext()) {
    const subFolder = subFolders.next();
    traverseFolders(subFolder, newPath, fileList);
  }
}

function createJsonResponse(data) {
  const json = JSON.stringify(data);
  return ContentService.createTextOutput(json)
    .setMimeType(ContentService.MimeType.JSON);
}
