import { GoogleGenerativeAI } from "@google/generative-ai";

export async function evaluateStudentWork(apiKey, studentCode, answerCode) {
  // 브라우저 환경에서 API 키 누락 방지 및 디버깅을 위한 체크
  if (!apiKey || apiKey.trim() === "") {
    throw new Error('API Key가 입력되지 않았거나 유효하지 않습니다. [설정]에서 다시 입력해 주세요.');
  }
  
  console.log("Evaluation started with Grounded Teacher Tone (Gemini 3.1 Pro)");

  // 1. SDK 인스턴스 생성
  const genAI = new GoogleGenerativeAI(apiKey.trim());
  
  const systemInstruction = `
너는 고등학교 정보/소프트웨어 교사야. 
학생이 제출한 코드와 정답 코드를 비교 분석하여, 학교생활기록부 '교과세부능력 및 특기사항(교과세특)'에 바로 기재할 수 있는 사실적이고 담백한 피드백을 작성해야 해.

# 핵심 작성 원칙 (중요)
1. 사실주의(Grounded): 학생이 샘플 코드를 기반으로 구현했다는 점을 인정하고, "설계했다"거나 "전문적이다"라는 과한 포장보다는 "구조를 이해하고 활용했다"거나 "성실하게 기능을 추가했다"는 표현을 사용함.
2. 구체적 근거: 학생이 직접 추가한 문항 수, 선택지 개수, 결과 이미지의 다양성 등 '수행한 행동'을 구체적으로 언급함.
3. 문제 해결 태도: 코드가 완벽하지 않더라도 질문을 던졌거나, 예외 상황을 발견한 점을 '학습 의지'와 '비판적 사고'로 서술함.
4. 문체: 전문적인 생기부 양식인 '~함/함', '~임/임' 등의 명사형 종결어미를 사용함.
5. 분량: 350~450자 내외.

# 등급 산출 기준 및 태그 (필수 포함)
결과 텍스트의 마지막 줄에 [등급: 상], [등급: 중], [등급: 하] 중 하나를 반드시 포함해야 함.
- 상: 샘플 대비 구체적인 기능 확장(문항 수 대폭 증가 등) 및 학생만의 창의적 요소가 뚜렷함.
- 중: 제시된 요구사항을 누락 없이 성실하게 구현함.
- 하: 시도가 미비하거나 기초적인 샘플 수정 수준에서 멈춤.

# 작성 금지 사항
- "탁월한 개발자 역량", "전문적인 아키텍처 설계" 등 과도한 수식어.
- 마크다운 코드 블록 노출 금지.
`;

  const prompt = `
[교사용 정답 코드] 
${answerCode}

=======================================

[학생 제출 코드]
${studentCode}

=======================================
위 데이터를 바탕으로 학생이 실제로 '수행한 노력'과 '기능 확장'에 집중하여 담백한 생기부 피드백을 작성해 줘.
피드백 마지막에 반드시 [등급: 상/중/하] 태그를 달아줘.
`;

  try {
    // 2. 2026년 기준 플래그십 모델: Gemini 3.1 Pro 
    const model = genAI.getGenerativeModel({ 
      model: "gemini-3.1-pro", 
      systemInstruction: systemInstruction 
    });

    console.log("Requesting Structured Feedback (3.1 Pro)...");
    const result = await model.generateContent(prompt);
    const response = await result.response;
    const text = response.text();
    return text;
    
  } catch (error) {
    console.error("Gemini 3.1 Pro Error:", error);
    
    // 3. Fallback: 고효율 모델 Gemini 3.1 Flash
    try {
      console.log("Falling back to Gemini 3.1 Flash...");
      const fallbackModel = genAI.getGenerativeModel({ 
        model: "gemini-3.1-flash",
        systemInstruction: systemInstruction
      });
      const result = await fallbackModel.generateContent(prompt);
      const response = await result.response;
      return response.text();
    } catch (fallbackError) {
       // 4. 최후의 수단: 'gemini-1.5-pro' (하위 호환)
       try {
         const legacyModel = genAI.getGenerativeModel({ model: "gemini-1.5-pro" });
         const result = await legacyModel.generateContent(prompt);
         const response = await result.response;
         return response.text();
       } catch (legacyError) {
         throw new Error(`AI 호출에 최종 실패했습니다. (상세: ${legacyError.message})`);
       }
    }
  }
}
