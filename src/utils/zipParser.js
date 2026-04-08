import JSZip from 'jszip';

// ZIP 파일을 파싱해서 브라우저 Iframe에 띄울 수 있는 Blob URL 및
// AI 분석용으로 쓸 텍스트(코드 전체)를 반환하는 함수
export async function processZipFile(file) {
  const zip = new JSZip();
  const contents = await zip.loadAsync(file);
  
  let htmlContent = '';
  let cssContent = '';
  let jsContent = '';
  let assets = {};

  // 1. 파일 분류 및 로드
  const fileArray = Object.values(contents.files).filter(f => !f.dir && !f.name.includes('__MACOSX'));
  
  for (const zipEntry of fileArray) {
    const fileName = zipEntry.name.toLowerCase();
    
    if (fileName.endsWith('index.html')) {
      htmlContent = await zipEntry.async('string');
    } else if (fileName.endsWith('.css')) {
      cssContent += await zipEntry.async('string') + '\n/*---*/\n';
    } else if (fileName.endsWith('.js')) {
      jsContent += await zipEntry.async('string') + '\n/*---*/\n';
    } else if (fileName.match(/\.(png|jpe?g|gif|svg)$/)) {
      assets[zipEntry.name] = await zipEntry.async('blob');
    }
  }

  // 만약 HTML 파일이 없다면 에러 처리
  if (!htmlContent) {
    throw new Error('index.html 파일이 압축파일 내에 없습니다.');
  }

  // 2. 에셋(이미지 등)을 Blob URL로 변환하여 HTML 내부의 경로 교체 (단순 매칭)
  let processedHtml = htmlContent;
  let processedCss = cssContent;
  const assetUrls = {};

  for (const [assetPath, assetBlob] of Object.entries(assets)) {
    assetUrls[assetPath] = URL.createObjectURL(assetBlob);
  }

  // [중복 방지 로직] 학생의 HTML에 이미 포함된 CSS/JS 태그를 제거합니다.
  // 우리가 이미 모든 내용을 추출하여 하단에 직접 주입(Inject)하고 있기 때문에, 기존 태크가 있으면 코드가 두 번 실행되어 SyntaxError가 납니다.
  processedHtml = processedHtml.replace(/<link[^>]*rel=["']stylesheet["'][^>]*>/gi, '<!-- CSS Removed -->');
  processedHtml = processedHtml.replace(/<script[^>]*src=[^>]*><\/script>/gi, '<!-- JS Removed -->');

  // 이미지/에셋 경로 수정 (blob url로 대체)
  for (const [path, url] of Object.entries(assetUrls)) {
    if (path.match(/\.(png|jpg|jpeg|gif|webp|svg)$/i)) {
      const escapedPath = path.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      processedHtml = processedHtml.replace(new RegExp(escapedPath, 'g'), url);
    }
  }

  // 3. CSS/JS를 HTML 내부에 Inject (Iframe 렌더링 용)
  let iframeHtml = processedHtml;
  
  // <head> 끝에 CSS 삽입
  if (cssContent) {
    const styleTag = `\n<style>\n${cssContent}\n</style>\n`;
    if (iframeHtml.includes('</head>')) {
      iframeHtml = iframeHtml.replace('</head>', `${styleTag}</head>`);
    } else {
      iframeHtml = styleTag + iframeHtml;
    }
  }

  // </body> 앞에 JS 삽입
  if (jsContent) {
    const scriptTag = `\n<script>\n${jsContent}\n</script>\n`;
    if (iframeHtml.includes('</body>')) {
      iframeHtml = iframeHtml.replace('</body>', `${scriptTag}</body>`);
    } else {
      iframeHtml += scriptTag;
    }
  }

  const iframeBlob = new Blob([iframeHtml], { type: 'text/html' });
  const previewUrl = URL.createObjectURL(iframeBlob);

  // AI 프롬프트 생성을 위한 전체 코드
  const combinedCode = `
==== [index.html] ====
${htmlContent}

==== [styles (CSS)] ====
${cssContent}

==== [scripts (JS)] ====
${jsContent}
  `;

  return {
    previewUrl,
    combinedCode
  };
}
