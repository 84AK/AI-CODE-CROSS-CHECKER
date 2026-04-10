import * as React from 'react'
const { useState, useEffect, useRef, useMemo } = React;
import { Settings, FileArchive, Play, Send, ChevronDown, CheckCircle2, User, Loader2, Download, Table, FileQuestion, FileCheck, LayoutGrid, LayoutList, TrendingUp, Users, ClipboardCheck, ArrowRight, AlertCircle, CheckCircle, CloudSync, Database, ExternalLink, RefreshCw, Search, X } from 'lucide-react'
import { processZipFile } from './utils/zipParser'
import { evaluateStudentWork } from './utils/aiEvaluator'
import { parseRosterFromExcel } from './utils/excelParser'
import { fetchDriveFiles, syncRosterWithDrive, fetchFileFromDrive } from './utils/driveHelper'
import { isNameMatch, NAME_MAP } from './utils/nameMapper'
import { FIXED_ROSTER, normalizeClassKey } from './utils/rosterFixedData'
import { motion, AnimatePresence } from 'framer-motion'

function App() {
  const [apiKey, setApiKey] = useState(import.meta.env.VITE_GEMINI_API_KEY || localStorage.getItem('gemini_api_key') || '')
  const [gasUrl, setGasUrl] = useState(import.meta.env.VITE_GAS_URL || localStorage.getItem('gas_url') || '')
  const [folderId, setFolderId] = useState(import.meta.env.VITE_DRIVE_FOLDER_ID || localStorage.getItem('drive_folder_id') || '')
  const [showSettings, setShowSettings] = useState(!(import.meta.env.VITE_GEMINI_API_KEY || localStorage.getItem('gemini_api_key')))
  const [selectedWeek, setSelectedWeek] = useState('1주차')
  
  const [viewMode, setViewMode] = useState('individual')
  const [isSyncing, setIsSyncing] = useState(false)
  const [isFetchingFile, setIsFetchingFile] = useState(false)
  
  // 학급 명단 데이터: [ { id, name, status, zipData, feedback, rating, rawRow } ]
  const [allDriveFiles, setAllDriveFiles] = useState([])
  const [roster, setRoster] = useState([])
  const [selectedClass, setSelectedClass] = useState('All')
  const [searchQuery, setSearchQuery] = useState('')
  const [activeStudentId, setActiveStudentId] = useState(null)
  
  const [answerCode, setAnswerCode] = useState('')
  const [isBatchEvaluating, setIsBatchEvaluating] = useState(false)
  const [batchProgress, setBatchProgress] = useState({ current: 0, total: 0 })
  const [workspaceTab, setWorkspaceTab] = useState('preview') // 'preview' | 'feedback'

  const fileInputRef = useRef(null)
  const excelInputRef = useRef(null)

  useEffect(() => {
    // 자동 명단 로드 (public 폴더에 있는 파일)
    const loadDefaultRoster = async () => {
      try {
        const res = await fetch('/original_roster_126.xlsx')
        if (res.ok) {
          const blob = await res.blob()
          const file = new File([blob], 'original_roster_126.xlsx', { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
          const rosterData = await parseRosterFromExcel(file)
          
          // 4개 반으로 필터링 및 이름 동기화 로직
          const newRoster = [];
          const classBuckets = {}; // { classNum: [studentRow] }
          
          rosterData.forEach(item => {
            const classNum = normalizeClassKey(item.classGroup);
            if (FIXED_ROSTER[classNum]) {
              if (!classBuckets[classNum]) classBuckets[classNum] = [];
              classBuckets[classNum].push(item);
            }
          });

          // 각 반별로 순서대로 이름을 동기화
          Object.keys(FIXED_ROSTER).forEach(classNum => {
            const fixedNames = FIXED_ROSTER[classNum];
            const currentStudents = classBuckets[classNum] || [];
            
            fixedNames.forEach((correctName, idx) => {
              const originalItem = currentStudents[idx] || { rawRow: {} };
              newRoster.push({
                id: `std_${Date.now()}_${classNum}_${idx}`,
                name: correctName,
                classGroup: `2학년 ${classNum}반`,
                status: 'none',
                zipData: null,
                feedback: null,
                rating: null,
                rawRow: originalItem.rawRow
              });
            });
          });

          setRoster(newRoster)
          console.log(`✅ 관리자 모드: 확정 명단(${newRoster.length}명) 동기화 완료`)
        }
      } catch (err) {
        console.error('기본 명단 자동 로드 실패:', err)
      }
    }
    loadDefaultRoster()
  }, [])

  useEffect(() => {
    const fetchAnswer = async () => {
      try {
        const response = await fetch(`/docs/${selectedWeek}.txt`)
        if (response.ok) {
          const text = await response.text()
          setAnswerCode(text)
        } else {
          setAnswerCode('해당 주차의 정답 파일을 불러오지 못했습니다.')
        }
      } catch (err) {
        setAnswerCode('정답 파일 로드 에러')
      }
    }
    fetchAnswer()
  }, [selectedWeek])

  // 주차 명칭 매핑 (앱 선택값 -> 엑셀 컬럼명)
  const weekColumnMap = {
    '1주차': 'week1',
    '2주차': 'week2',
    '3주차': 'week3',
    '4주차': 'week4',
    'Pose_week1': 'POSE_Week1',
    'Pose_week2': 'POSE_Week2',
    'Pose_week3': 'POSE_Week3',
    'Pose_week4': 'POSE_Week4'
  }



  const handleExcelUpload = async (e) => {
    const file = e.target.files[0]
    if (!file) return
    try {
      const rosterData = await parseRosterFromExcel(file)
      
      const newRoster = [];
      const classBuckets = {};
      
      rosterData.forEach(item => {
        const classNum = normalizeClassKey(item.classGroup);
        if (FIXED_ROSTER[classNum]) {
          if (!classBuckets[classNum]) classBuckets[classNum] = [];
          classBuckets[classNum].push(item);
        }
      });

      Object.keys(FIXED_ROSTER).forEach(classNum => {
        const fixedNames = FIXED_ROSTER[classNum];
        const currentStudents = classBuckets[classNum] || [];
        
        fixedNames.forEach((correctName, idx) => {
          const originalItem = currentStudents[idx] || { rawRow: {} };
          newRoster.push({
            id: `std_${Date.now()}_${classNum}_${idx}`,
            name: correctName,
            classGroup: `2학년 ${classNum}반`,
            status: 'none',
            zipData: null,
            feedback: null,
            rating: null,
            rawRow: originalItem.rawRow
          });
        });
      });

      setRoster(newRoster)
      alert(`${newRoster.length}명의 명단이 확정 명단으로 동기화되었습니다.`)
    } catch (err) {
      alert(`명단 로드 실패: ${err.message}`)
    }
    e.target.value = ''
  }

  const handleZipUpload = async (files) => {
    if (roster.length === 0) {
      alert('먼저 엑셀 명단을 업로드해주세요.')
      return
    }

    const updatedRoster = [...roster]
    let matchCount = 0

    for (const file of files) {
      if (!file.name.toLowerCase().endsWith('.zip')) continue
      try {
        const zipResult = await processZipFile(file)
        const fileName = file.name.normalize('NFC').toLowerCase()
        const matchedIndex = updatedRoster.findIndex(s => isNameMatch(fileName, s.name))
        
        if (matchedIndex !== -1) {
          updatedRoster[matchedIndex] = {
            ...updatedRoster[matchedIndex],
            status: 'submitted',
            zipData: zipResult
          }
          matchCount++
        }
      } catch (e) {
        console.error(`Error: ${file.name}`, e)
      }
    }

    setRoster(updatedRoster)
    if (matchCount > 0) setViewMode('summary')
  }

  const handleDriveSync = async () => {
    if (!gasUrl || !folderId) {
      alert('설정에서 GAS URL과 구글 드라이브 폴더 ID를 먼저 입력해주세요.')
      setShowSettings(true)
      return
    }
    if (roster.length === 0) {
      alert('먼저 명단을 로드해주세요.')
      return
    }
    setIsSyncing(true)
    try {
      const files = await fetchDriveFiles(gasUrl, folderId)
      setAllDriveFiles(files) // 전체 파일 목록 보관
      const updatedRoster = syncRosterWithDrive(roster, files, selectedWeek)
      setRoster(updatedRoster)
      alert(`${files.length}개의 드라이브 파일을 확인했고, 명단과 동기화했습니다.`)
    } catch (err) {
      alert(`동기화 실패: ${err.message}`)
    } finally {
      setIsSyncing(false)
    }
  }

  // 주차(selectedWeek)가 변경될 때 캐시된 드라이브 파일 목록을 바탕으로 명단 업데이트
  useEffect(() => {
    if (allDriveFiles.length > 0 && roster.length > 0) {
      const updatedRoster = syncRosterWithDrive(roster, allDriveFiles, selectedWeek)
      setRoster(updatedRoster)
    }
  }, [selectedWeek]);

  const base64ToBlob = (base64, mimeType) => {
    const byteCharacters = atob(base64);
    const byteNumbers = new Array(byteCharacters.length);
    for (let i = 0; i < byteCharacters.length; i++) {
        byteNumbers[i] = byteCharacters.charCodeAt(i);
    }
    const byteArray = new Uint8Array(byteNumbers);
    return new Blob([byteArray], {type: mimeType});
  };

  const handleLoadDriveFile = async (student) => {
    if (!student.driveFile || student.zipData) return;
    
    setIsFetchingFile(true);
    try {
      // 직접 fetch 대신 GAS 프록시를 통해 Base64 데이터를 가져옴 (CORS 해결)
      const fileResponse = await fetchFileFromDrive(gasUrl, student.driveFile.id);
      
      const blob = base64ToBlob(fileResponse.data, fileResponse.mimeType);
      const fileName = fileResponse.name.toLowerCase();
      
      if (fileName.endsWith('.zip')) {
        const zipResult = await processZipFile(blob);
        setRoster(prev => prev.map(s => s.id === student.id ? { ...s, zipData: zipResult } : s));
      } else if (fileName.endsWith('.html') || fileName.endsWith('.htm')) {
        const text = await blob.text();
        const htmlBlob = new Blob([text], { type: 'text/html' });
        const previewUrl = URL.createObjectURL(htmlBlob);
        setRoster(prev => prev.map(s => s.id === student.id ? {
          ...s,
          zipData: {
            previewUrl: previewUrl,
            combinedCode: text
          }
        } : s));
      } else {
        const text = await blob.text();
        setRoster(prev => prev.map(s => s.id === student.id ? { 
          ...s, 
          zipData: { 
            previewUrl: 'text-mode', 
            combinedCode: text 
          } 
        } : s));
      }
    } catch (err) {
      console.error("File Loading Error Details:", {
        student: student.name,
        fileName: student.driveFile?.name,
        error: err.message,
        stack: err.stack
      });
      
      let errorMsg = `파일 로딩 실패: ${err.message}\n\n`;
      if (err.message.includes('central directory')) {
        errorMsg += `[원인 가능성] 학생이 올린 파일이 올바른 ZIP 형식이 아니거나 손상되었을 수 있습니다. 직접 드라이브에서 파일을 열어 확인해 보세요.`;
      } else {
        errorMsg += `GAS 권한 승인 및 '모든 사용자' 배포 여부를 다시 확인해 주세요.`;
      }
      
      alert(errorMsg);
    } finally {
      setIsFetchingFile(false);
    }
  };

  useEffect(() => {
    if (activeStudentId && viewMode === 'individual') {
      const student = roster.find(s => s.id === activeStudentId);
      if (student && student.driveFile && !student.zipData && !isFetchingFile) {
        handleLoadDriveFile(student);
      }
    }
  }, [activeStudentId, roster, viewMode]);


  const performEvaluation = async (studentId) => {
    if (!apiKey) return
    const student = roster.find(s => s.id === studentId)
    if (!student || !student.zipData) return

    setRoster(prev => prev.map(s => s.id === studentId ? { ...s, status: 'evaluating' } : s))

    try {
      const fullText = await evaluateStudentWork(apiKey, student.zipData.combinedCode, answerCode)
      const ratingMatch = fullText.match(/\[등급:\s*(상|중|하)\]/)
      const rating = ratingMatch ? ratingMatch[1] : '중'
      const feedback = fullText.replace(/\[등급:\s*(상|중|하)\]/, '').trim()

      setRoster(prev => prev.map(s => s.id === studentId ? { ...s, status: 'evaluated', feedback, rating } : s))
    } catch (e) {
      setRoster(prev => prev.map(s => s.id === studentId ? { ...s, status: 'submitted', error: e.message } : s))
    }
  }

  const runBatchEvaluation = async () => {
    const toEvaluate = roster.filter(s => s.status === 'submitted')
    if (toEvaluate.length === 0) return
    setIsBatchEvaluating(true)
    setBatchProgress({ current: 0, total: toEvaluate.length })
    for (let i = 0; i < toEvaluate.length; i++) {
      setBatchProgress(prev => ({ ...prev, current: i + 1 }))
      await performEvaluation(toEvaluate[i].id)
    }
    setIsBatchEvaluating(false)
    setBatchProgress({ current: 0, total: 0 })
    alert('모든 과제 평가가 완료되었습니다.')
  }

  const exportCSV = () => {
    if (roster.length === 0) return
    let csvContent = "data:text/csv;charset=utf-8,\uFEFF이름,명단현황,파일현황,등급,피드백\n"
    const targetCol = weekColumnMap[selectedWeek] || 'week1'
    roster.forEach(s => {
      const sheetVal = s.rawRow?.[targetCol]
      const sheetStatus = (sheetVal === true || String(sheetVal).toUpperCase() === 'TRUE') ? '제출(O)' : '미제출(X)'
      const fileStatus = s.status === 'none' ? '파일없음' : '파일있음'
      csvContent += `"${s.name}","${sheetStatus}","${fileStatus}","${s.rating || '-'}","${(s.feedback || '').replace(/"/g, '""')}"\n`
    })
    const link = document.createElement("a")
    link.href = encodeURI(csvContent)
    link.download = `교차검증리포트_${selectedWeek}.csv`
    link.click()
  }

  // 반별 필터링용 데이터 계산
  const availableClasses = useMemo(() => {
    const classes = [...new Set(roster.map(s => s.classGroup))].filter(c => c && c !== "Unknown").sort()
    return ['All', ...classes]
  }, [roster])

  const filteredRoster = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return roster
      .filter(s => selectedClass === 'All' || s.classGroup === selectedClass)
      .filter(s => {
        if (!q) return true;
        // 1. 이름 직접 포함 체크
        if (s.name.toLowerCase().includes(q)) return true;
        // 2. NAME_MAP에서 해당 학생의 별칭 확인 (예: ALEXEY -> 알렉스, alex 등)
        for (const [official, aliases] of Object.entries(NAME_MAP)) {
          if (s.name.toLowerCase() === official.toLowerCase() || aliases.some(a => s.name.toLowerCase().includes(a.toLowerCase()))) {
            // 학생이 이 alias 그룹에 속하면, 검색어가 official이나 별칭 중 하나와 일치하는지 확인
            if (official.toLowerCase().includes(q) || aliases.some(a => a.toLowerCase().includes(q))) {
              return true;
            }
          }
        }
        return false;
      })
  }, [roster, selectedClass, searchQuery])

  const activeStudent = roster.find(s => s.id === activeStudentId)

  // 통계 계산 - filteredRoster 기준 (반 필터링 적용)
  const stats = useMemo(() => {
    const targetCol = weekColumnMap[selectedWeek] || 'week1'
    const total = filteredRoster.length
    const sheetSubmitted = filteredRoster.filter(s => {
      const val = s.rawRow?.[targetCol]
      return val === true || String(val).toUpperCase() === 'TRUE'
    }).length
    const fileMatched = filteredRoster.filter(s => s.status !== 'none').length
    const evaluated = filteredRoster.filter(s => s.status === 'evaluated').length
    return { total, sheetSubmitted, fileMatched, evaluated }
  }, [filteredRoster, selectedWeek])

  return (
    <div className="flex flex-col h-screen w-screen p-4 gap-4 bg-[#020617] font-sans text-slate-200 overflow-hidden">
      
      {/* Batch Progress Overlay */}
      <AnimatePresence>
        {isBatchEvaluating && (
          <motion.div initial={{ y: -50, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -50, opacity: 0 }} className="fixed top-6 left-1/2 -translate-x-1/2 z-[120] w-full max-w-md">
            <div className="glass-panel p-4 border-indigo-500/30 shadow-2xl">
              <div className="flex justify-between items-center mb-2">
                <span className="text-[10px] font-black text-indigo-400 uppercase tracking-tighter">Analyzing Session ({batchProgress.current}/{batchProgress.total})</span>
                <span className="text-[10px] font-black">{Math.round((batchProgress.current/batchProgress.total)*100)}%</span>
              </div>
              <div className="h-1.5 w-full bg-slate-800 rounded-full overflow-hidden">
                <motion.div className="h-full bg-indigo-500" initial={{ width: 0 }} animate={{ width: `${(batchProgress.current/batchProgress.total)*100}%` }} />
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <header className="glass-panel px-6 py-4 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-4">
          <TrendingUp className="w-6 h-6 text-indigo-400" />
          <h1 className="text-xl font-black italic tracking-tighter">AI CODE CROSS-CHECKER <span className="text-[10px] bg-indigo-600 px-2 py-0.5 rounded ml-2 not-italic">V2.2</span></h1>
          <div className="h-6 w-px bg-slate-800 mx-2" />
          <div className="flex bg-slate-900 p-1 rounded-xl border border-white/5 shadow-inner">
            <button onClick={() => setViewMode('individual')} className={`flex items-center gap-2 px-4 py-1.5 rounded-lg text-xs font-bold transition-all ${viewMode === 'individual' ? 'bg-indigo-600 text-white shadow-lg' : 'text-slate-500 hover:text-slate-300'}`}>
              <LayoutList className="w-3.5 h-3.5" /> 개별 검토
            </button>
            <button onClick={() => setViewMode('summary')} className={`flex items-center gap-2 px-4 py-1.5 rounded-lg text-xs font-bold transition-all ${viewMode === 'summary' ? 'bg-indigo-600 text-white shadow-lg' : 'text-slate-500 hover:text-slate-300'}`}>
              <LayoutGrid className="w-3.5 h-3.5" /> 교차 검증 리포트
            </button>
          </div>
        </div>
        
        <div className="flex items-center gap-3">
          <button onClick={handleDriveSync} disabled={isSyncing} className={`glass-button px-4 py-2 text-xs flex items-center gap-2 text-indigo-400 border-indigo-500/20 ${isSyncing ? 'animate-pulse' : ''}`}>
            {isSyncing ? <RefreshCw className="w-4 h-4 animate-spin" /> : <CloudSync className="w-4 h-4" />} 구글 드라이브 동기화
          </button>
          <button onClick={() => excelInputRef.current.click()} className="glass-button px-4 py-2 text-xs flex items-center gap-2 text-emerald-400 border-emerald-500/20">
            <Table className="w-4 h-4" /> 명단 업로드 (Excel)
          </button>
          <input type="file" ref={excelInputRef} className="hidden" accept=".xlsx,.xls,.csv" onChange={handleExcelUpload} />
          <button onClick={exportCSV} className="glass-button px-4 py-2 text-xs flex items-center gap-2 text-amber-400 border-amber-500/20">
            <Download className="w-4 h-4" /> 리포트 저장
          </button>
          <div className="relative group">
            <select value={selectedWeek} onChange={(e) => setSelectedWeek(e.target.value)} className="appearance-none glass-input px-4 py-2 pr-10 cursor-pointer text-xs font-bold ring-indigo-500/30">
              <optgroup label="일반 주차 과제" className="bg-slate-900">
                <option value="1주차">1주차 과제</option>
                <option value="2주차">2주차 과제</option>
                <option value="3주차">3주차 과제</option>
                <option value="4주차">4주차 과제</option>
              </optgroup>
              <optgroup label="Pose 프로젝트 과제" className="bg-slate-900">
                <option value="Pose_week1">POSE (Week 1)</option>
                <option value="Pose_week2">POSE (Week 2)</option>
                <option value="Pose_week3">POSE (Week 3)</option>
                <option value="Pose_week4">POSE (Week 4)</option>
              </optgroup>
            </select>
            <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 w-3 h-3 text-slate-400" />
          </div>
          <button onClick={() => setShowSettings(true)} className="glass-button p-2 hover:bg-white/10 transition-colors"><Settings className="w-4 h-4" /></button>
        </div>
      </header>

      <main className="flex-1 flex gap-4 min-h-0">
        
        {/* Sidebar */}
        <aside className={`flex flex-col gap-4 overflow-hidden transition-all duration-500 ${viewMode === 'individual' ? 'w-[320px]' : 'w-0 opacity-0'}`}>
          {/* Class Filter - 반 정보가 있을 때만 표시 */}
          {availableClasses.length > 1 && (
            <div className="glass-panel p-3 flex flex-col gap-2 border-white/5 bg-slate-900/40">
              <span className="text-[10px] font-black text-slate-500 uppercase tracking-widest pl-1">Filter by Class</span>
              <div className="flex gap-1.5 overflow-x-auto pb-1 no-scrollbar">
                {availableClasses.map(cls => (
                  <button 
                    key={cls}
                    onClick={() => setSelectedClass(cls)}
                    className={`px-3 py-1 rounded-full text-[10px] font-black whitespace-nowrap transition-all border ${
                      selectedClass === cls 
                        ? 'bg-indigo-600 border-indigo-400 text-white shadow-lg' 
                        : 'bg-white/5 border-white/5 text-slate-400 hover:bg-white/10 hover:text-slate-300'
                    }`}
                  >
                    {cls === 'All' ? '전체' : cls}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* 이름 검색 - 항상 표시 */}
          <div className="glass-panel p-3 border-white/5 bg-slate-900/40">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-500" />
              <input
                type="text"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="학생 이름 검색..."
                className="w-full bg-white/5 border border-white/10 rounded-lg pl-8 pr-8 py-2 text-xs text-slate-300 placeholder-slate-600 focus:outline-none focus:border-indigo-500/50 focus:ring-1 focus:ring-indigo-500/30 transition-all"
              />
              {searchQuery && (
                <button onClick={() => setSearchQuery('')} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300 transition-colors">
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          <div className="glass-panel flex flex-col overflow-hidden flex-1">
            <div className="p-5 border-b border-white/5" onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); handleZipUpload(e.dataTransfer.files) }}>
              <h2 className="font-black text-xs text-slate-500 uppercase tracking-widest mb-4 flex items-center gap-2">
                <Users className="w-4 h-4" /> Student Roster
              </h2>
              <div onClick={() => fileInputRef.current.click()} className="border-2 border-dashed border-slate-700 rounded-2xl p-6 hover:bg-indigo-500/5 hover:border-indigo-500/40 transition-all cursor-pointer text-center group">
                <FileArchive className="w-6 h-6 text-slate-600 group-hover:text-indigo-400 mx-auto mb-2" />
                <p className="text-[10px] text-slate-500 group-hover:text-slate-300 font-bold">과제 ZIP 뭉치 드롭</p>
              </div>
              <input type="file" multiple ref={fileInputRef} className="hidden" accept=".zip" onChange={e => handleZipUpload(e.target.files)} />
            </div>
            <div className="flex-1 overflow-y-auto p-2 custom-scrollbar">
              <h3 className="text-[10px] font-black text-slate-500 p-4 uppercase tracking-widest border-b border-white/5 flex justify-between items-center bg-slate-900/50 sticky top-0 z-10 backdrop-blur-md">
                <span>
                  {selectedClass !== 'All' ? selectedClass + '반' : '전체'} &nbsp;
                  <span className="text-emerald-400">{filteredRoster.filter(s => s.status !== 'none').length}</span>
                  <span className="text-slate-600"> / {filteredRoster.length}명 제출</span>
                </span>
                <span className="text-[9px] text-slate-600 font-bold">
                  {Math.round(filteredRoster.length > 0 ? filteredRoster.filter(s => s.status !== 'none').length / filteredRoster.length * 100 : 0)}%
                </span>
              </h3>
              {filteredRoster.map(std => {
                const active = activeStudentId === std.id
                const targetCol = weekColumnMap[selectedWeek] || 'week1'
                const sheetVal = std.rawRow?.[targetCol]
                const isSheetSubmitted = sheetVal === true || String(sheetVal).toUpperCase() === 'TRUE'
                const isFileMatched = std.status !== 'none'
                
                return (
                  <button
                    key={std.id} onClick={() => setActiveStudentId(std.id)}
                    className={`w-full flex items-center justify-between p-3 rounded-xl mb-1 text-left transition-all relative ${active ? 'bg-indigo-600/30 border border-indigo-500/50 shadow-lg' : 'hover:bg-white/5 border border-transparent'}`}
                  >
                    <div className="flex items-center gap-3 overflow-hidden">
                      <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${isFileMatched ? 'bg-emerald-500/20 text-emerald-400 shadow-inner' : isSheetSubmitted ? 'bg-amber-500/20 text-amber-400 animate-pulse' : 'bg-slate-800 text-slate-600'}`}>
                        {isFileMatched ? <CheckCircle className="w-4 h-4" /> : isSheetSubmitted ? <AlertCircle className="w-4 h-4" /> : <FileQuestion className="w-4 h-4" />}
                      </div>
                      <div className="flex flex-col">
                        <span className={`text-xs font-bold truncate ${active ? 'text-white' : 'text-slate-300'}`}>{std.name}</span>
                        <div className="flex items-center gap-1">
                          {std.driveFile && <CloudSync className="w-2.5 h-2.5 text-indigo-400" />}
                          {isSheetSubmitted && !isFileMatched && <span className="text-[8px] text-amber-500 font-black tracking-tighter">파일 누락됨</span>}
                        </div>
                      </div>
                    </div>
                    {std.status === 'evaluated' && <span className="text-[9px] font-black px-1.5 py-0.5 rounded-md bg-white/10 text-white">{std.rating}</span>}
                  </button>
                )
              })}
            </div>
          </div>
        </aside>

        {/* Workspace */}
        <div className="flex-1 flex flex-col gap-4 min-w-0">
          <AnimatePresence mode="wait">
            {viewMode === 'individual' ? (
              <motion.div key="ind" initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.98 }} className="flex-1 flex flex-col min-h-0">
                {/* 탭 헤더 */}
                <div className="flex items-center gap-1 mb-3 bg-slate-900/60 p-1 rounded-xl border border-white/5 self-start">
                  <button
                    onClick={() => setWorkspaceTab('preview')}
                    className={`flex items-center gap-2 px-4 py-1.5 rounded-lg text-xs font-bold transition-all ${
                      workspaceTab === 'preview'
                        ? 'bg-indigo-600 text-white shadow-lg'
                        : 'text-slate-500 hover:text-slate-300'
                    }`}
                  >
                    <FileCheck className="w-3.5 h-3.5" /> 미리보기
                  </button>
                  <button
                    onClick={() => setWorkspaceTab('feedback')}
                    className={`flex items-center gap-2 px-4 py-1.5 rounded-lg text-xs font-bold transition-all ${
                      workspaceTab === 'feedback'
                        ? 'bg-indigo-600 text-white shadow-lg'
                        : 'text-slate-500 hover:text-slate-300'
                    }`}
                  >
                    <ClipboardCheck className="w-3.5 h-3.5" />
                    AI 피드백
                    {activeStudent?.rating && (
                      <span className="ml-1 px-1.5 py-0.5 rounded-md bg-white/20 text-[9px] font-black">{activeStudent.rating}</span>
                    )}
                  </button>
                </div>

                {/* 탭 본문 */}
                <AnimatePresence mode="wait">
                  {workspaceTab === 'preview' ? (
                    <motion.div key="preview" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="flex-1 glass-panel overflow-hidden border-none shadow-2xl relative bg-white">
                      {activeStudent?.zipData ? (
                        activeStudent.zipData.previewUrl === 'text-mode' ? (
                          <div className="w-full h-full bg-slate-900 p-8 overflow-auto custom-scrollbar">
                            <h4 className="text-indigo-400 font-black text-xs mb-4 uppercase tracking-widest flex items-center gap-2">
                              <Database className="w-4 h-4" /> Text Source Viewer
                            </h4>
                            <pre className="text-sm text-slate-300 font-mono leading-relaxed whitespace-pre-wrap selection:bg-indigo-500/30">
                              {activeStudent.zipData.combinedCode}
                            </pre>
                          </div>
                        ) : (
                          <iframe src={activeStudent.zipData.previewUrl} className="w-full h-full border-0" title="Preview" sandbox="allow-scripts allow-same-origin" />
                        )
                      ) : isFetchingFile ? (
                        <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-950 gap-4 text-indigo-400">
                          <Loader2 className="w-12 h-12 animate-spin opacity-50" />
                          <p className="font-black italic uppercase tracking-widest text-[10px] animate-pulse">Fetching content from Drive...</p>
                        </div>
                      ) : (
                        <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-950 gap-4 text-slate-700">
                          <FileQuestion className="w-16 h-16 opacity-20" />
                          <p className="font-black italic uppercase tracking-widest text-sm">Waiting for Selection...</p>
                        </div>
                      )}
                    </motion.div>
                  ) : (
                    <motion.div key="feedback" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="flex-1 glass-panel flex flex-col p-6 border-white/5 min-h-0">
                      <div className="flex justify-between items-center mb-4 shrink-0">
                        <h3 className="font-black text-sm text-slate-300 flex items-center gap-2 uppercase tracking-tight">
                          <ClipboardCheck className="w-4 h-4 text-indigo-400" /> AI Feedback Panel
                          {activeStudent && <span className="text-indigo-500 ml-2">[{activeStudent.name}]</span>}
                        </h3>
                        {activeStudent?.zipData && (
                          <button
                            onClick={() => performEvaluation(activeStudent.id)}
                            disabled={activeStudent.status === 'evaluating'}
                            className="glass-button px-4 py-2 text-xs flex items-center gap-2 text-indigo-400 border-indigo-500/20 disabled:opacity-40"
                          >
                            {activeStudent.status === 'evaluating'
                              ? <><Loader2 className="w-3.5 h-3.5 animate-spin" /> 분석 중...</>
                              : <><Play className="w-3.5 h-3.5" /> 분석 시작</>
                            }
                          </button>
                        )}
                      </div>
                      <div className="flex-1 bg-black/40 rounded-2xl p-5 overflow-y-auto text-sm text-slate-400 custom-scrollbar leading-relaxed">
                        {activeStudent?.feedback
                          ? <span className="whitespace-pre-wrap">{activeStudent.feedback}</span>
                          : "과제를 선택하고 분석 버튼을 눌러주세요."
                        }
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </motion.div>
            ) : (
              <motion.div key="sum" initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 30 }} className="flex-1 flex flex-col gap-4 min-h-0">
                {/* Stats Grid */}
                <div className="grid grid-cols-4 gap-4">
                  {[
                    { label: '학급 총원', val: stats.total, icon: Users, color: 'text-white' },
                    { label: '엑셀 제출 표기(TRUE)', val: stats.sheetSubmitted, icon: ClipboardCheck, color: 'text-indigo-400' },
                    { label: '드라이브 파일 매칭', val: stats.fileMatched, icon: FileCheck, color: 'text-emerald-400' },
                    { label: 'AI 평가 완료', val: stats.evaluated, icon: CheckCircle2, color: 'text-sky-400' },
                  ].map((s, i) => (
                    <div key={i} className="glass-panel p-6 flex items-center justify-between group hover:border-indigo-500/30 transition-all border-white/5">
                      <div className="flex flex-col">
                        <span className="text-[10px] font-black text-slate-600 uppercase mb-2 tracking-widest">{s.label}</span>
                        <span className={`text-3xl font-black ${s.color}`}>{s.val}</span>
                      </div>
                      <div className="p-4 bg-white/5 rounded-2xl group-hover:scale-110 transition-transform">
                        <s.icon className={`w-8 h-8 ${s.color}`} />
                      </div>
                    </div>
                  ))}
                </div>

                {/* Dashboard Table */}
                <div className="flex-1 glass-panel p-6 overflow-hidden flex flex-col border-white/5">
                  <div className="flex justify-between items-center mb-4">
                    <div className="flex flex-col gap-2">
                      <h3 className="font-black text-indigo-400 italic text-lg">CROSS-CHECK REPORT</h3>
                      {/* 반 필터 칩 */}
                      {availableClasses.length > 1 && (
                        <div className="flex gap-1.5 flex-wrap">
                          {availableClasses.map(cls => (
                            <button
                              key={cls}
                              onClick={() => setSelectedClass(cls)}
                              className={`px-3 py-1 rounded-full text-[10px] font-black whitespace-nowrap transition-all border ${
                                selectedClass === cls
                                  ? 'bg-indigo-600 border-indigo-400 text-white shadow-lg'
                                  : 'bg-white/5 border-white/5 text-slate-400 hover:bg-white/10 hover:text-slate-300'
                              }`}
                            >
                              {cls === 'All' ? '전체' : cls}
                            </button>
                          ))}
                          {selectedClass !== 'All' && (
                            <span className="text-[10px] text-slate-500 self-center ml-2">
                              {filteredRoster.filter(s => s.status !== 'none').length} / {filteredRoster.length}명 제출
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                    {roster.some(s => s.status === 'submitted') && !isBatchEvaluating && (
                      <button onClick={runBatchEvaluation} className="bg-indigo-600 hover:bg-indigo-500 text-white px-6 py-2.5 rounded-2xl text-[11px] font-black shadow-xl shadow-indigo-900/40 flex items-center gap-2 transform active:scale-95 transition-all">
                        미평가 과제 일괄 검증 시작 <ArrowRight className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                  <div className="flex-1 overflow-y-auto custom-scrollbar pr-2">
                    <table className="w-full border-separate border-spacing-y-2">
                      <thead className="sticky top-0 bg-[#020617] text-[10px] font-black text-slate-600 uppercase tracking-widest z-10">
                        <tr>
                          <th className="px-6 py-4 text-left">학생명</th>
                          <th className="px-6 py-4 text-left">엑셀 현황</th>
                          <th className="px-6 py-4 text-left">파일 교차 검증</th>
                          <th className="px-6 py-4 text-left">산출 등급</th>
                          <th className="px-6 py-4 text-right">상세</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredRoster.map(std => {
                          const targetCol = weekColumnMap[selectedWeek] || 'week1'
                          const sheetVal = std.rawRow?.[targetCol]
                          const isSheetSubmitted = sheetVal === true || String(sheetVal).toUpperCase() === 'TRUE'
                          const isFileMatched = std.status !== 'none'
                          
                          return (
                            <tr key={std.id} className="group hover:bg-indigo-500/5 transition-all">
                              <td className="px-6 py-4 bg-slate-900/40 rounded-l-2xl border-y border-l border-white/5 font-black text-slate-200">{std.name}</td>
                              <td className="px-6 py-4 bg-slate-900/40 border-y border-white/5">
                                <span className={`text-[10px] font-black px-3 py-1 rounded-full ${isSheetSubmitted ? 'bg-indigo-500/10 text-indigo-400' : 'bg-slate-800 text-slate-600'}`}>
                                  {isSheetSubmitted ? 'TRUE (제출함)' : 'FALSE (미제출)'}
                                </span>
                              </td>
                                <td className="px-6 py-4 bg-slate-900/40 border-y border-white/5">
                                  {isFileMatched ? (
                                    <div className="flex items-center gap-2 text-emerald-400 text-xs font-bold">
                                      <CheckCircle className="w-4 h-4" /> {std.driveFile ? '드라이브 연동' : '파일 일치'}
                                    </div>
                                  ) : isSheetSubmitted ? (
                                    <div className="flex items-center gap-2 text-amber-400 text-xs font-bold animate-pulse">
                                      <AlertCircle className="w-4 h-4" /> 명단엔 있으나 파일 없음!
                                    </div>
                                  ) : (
                                    <span className="text-slate-600 text-xs font-bold">-</span>
                                  )}
                                </td>
                              <td className="px-6 py-4 bg-slate-900/40 border-y border-white/5">
                                {std.rating ? (
                                  <span className={`text-[10px] font-black px-2.5 py-1 rounded-lg ${
                                    std.rating === '상' ? 'bg-indigo-600 text-white shadow-lg' : 
                                    std.rating === '중' ? 'bg-emerald-600 text-white' : 'bg-amber-600 text-white'
                                  }`}>{std.rating} TIER</span>
                                ) : '-'}
                              </td>
                              <td className="px-6 py-4 bg-slate-900/40 rounded-r-2xl border-y border-r border-white/5 text-right">
                                <button onClick={() => { setActiveStudentId(std.id); setViewMode('individual'); }} className="p-2 text-slate-700 hover:text-white transition-all"><ArrowRight className="w-4 h-4" /></button>
                              </td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </main>

      {/* Settings remains same */}
      {showSettings && (
        <div className="fixed inset-0 bg-[#020617]/95 backdrop-blur-xl flex items-center justify-center z-[150] p-4">
          <div className="glass-panel p-10 w-full max-w-2xl shadow-2xl border-white/10 overflow-y-auto max-h-[90vh]">
            <h2 className="text-xl font-black mb-8 text-white flex items-center gap-3">SYSTEM SECURITY & DRIVE CONFIG</h2>
            <form onSubmit={(e) => {
              e.preventDefault()
              const formData = new FormData(e.target)
              const key = formData.get('apiKey')
              const gUrl = formData.get('gasUrl')
              const fId = formData.get('folderId')
              
              localStorage.setItem('gemini_api_key', key)
              localStorage.setItem('gas_url', gUrl)
              localStorage.setItem('drive_folder_id', fId)
              
              setApiKey(key)
              setGasUrl(gUrl)
              setFolderId(fId)
              setShowSettings(false)
            }} className="flex flex-col gap-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="md:col-span-2">
                  <label className="block text-[10px] font-black text-slate-500 mb-2 uppercase tracking-widest">Master Gemini API Key</label>
                  <input type="password" name="apiKey" defaultValue={apiKey} placeholder="AIzaSy..." className="glass-input w-full px-5 py-4 text-sm font-mono" required />
                  <p className="text-[10px] text-slate-600 mt-2 font-bold italic">* Latest Model: gemini-3.1-pro / gemini-3-flash</p>
                </div>
                <div>
                  <label className="block text-[10px] font-black text-slate-500 mb-2 uppercase tracking-widest">Google Apps Script URL</label>
                  <input type="text" name="gasUrl" defaultValue={gasUrl} placeholder="https://script.google.com/macros/s/.../exec" className="glass-input w-full px-5 py-4 text-sm font-mono" />
                </div>
                <div>
                  <label className="block text-[10px] font-black text-slate-500 mb-2 uppercase tracking-widest">Root Folder ID</label>
                  <input type="text" name="folderId" defaultValue={folderId} placeholder="1AaBbCc..." className="glass-input w-full px-5 py-4 text-sm font-mono" />
                </div>
              </div>
              
              <div className="bg-white/5 p-5 rounded-2xl border border-white/5">
                <h4 className="text-xs font-black text-indigo-400 mb-2 flex items-center gap-2"><ExternalLink className="w-3.5 h-3.5" /> 연동 가이드</h4>
                <ol className="text-[11px] text-slate-400 space-y-2 opacity-80 list-decimal pl-4">
                  <li>구글 드라이브 루트 폴더(예: ai playground)의 ID를 입력하세요.</li>
                  <li>제공된 <code className="text-indigo-300">DriveSync.gs</code> 코드를 구글 앱스 스크립트에 붙여넣고 <b>'웹 앱'</b>으로 배포하세요.</li>
                  <li>배포된 URL을 위에 입력한 후 저장하세요.</li>
                  <li>이제 '구글 드라이브 동기화' 버튼을 눌러 실시간으로 제출 현황을 체크할 수 있습니다.</li>
                </ol>
              </div>

                      <div className="flex justify-end gap-3 pt-4">
                {apiKey && <button type="button" onClick={() => setShowSettings(false)} className="px-6 py-2 text-xs font-bold text-slate-500">BACK</button>}
                <button type="submit" className="px-8 py-2 bg-indigo-600 rounded-xl text-xs font-black text-white hover:bg-indigo-500 shadow-xl shadow-indigo-900/40">SAVE CONFIG</button>
              </div>
              <div className="text-center pt-4 border-t border-white/5">
                <a href="https://litt.ly/aklabs" target="_blank" rel="noreferrer" className="text-[10px] font-black text-slate-600 hover:text-indigo-400 transition-colors tracking-tighter uppercase flex items-center justify-center gap-2">
                  Powered by AK LABS <ExternalLink className="w-2.5 h-2.5" />
                </a>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}

export default App
