"use client";
import { useState, useRef, useEffect } from "react";

// 간단한 마크다운 렌더링 함수
const renderMarkdown = (text: string) => {
  if (!text) return "";
  
  // HTML 이스케이프
  let html = text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");

  // 코드 블록 (```) - 먼저 처리
  html = html.replace(/```([\s\S]*?)```/g, '<pre style="background: #f5f5f5; padding: 12px; border-radius: 8px; margin: 8px 0; overflow-x: auto; font-family: monospace; border: 1px solid #e0e0e0;"><code>$1</code></pre>');
  
  // 인라인 코드 (`)
  html = html.replace(/`([^`]+)`/g, '<code style="background: #f5f5f5; padding: 2px 6px; border-radius: 4px; font-family: monospace; color: #d63384;">$1</code>');
  
  // 볼드 (**)
  html = html.replace(/\*\*(.*?)\*\*/g, '<strong style="font-weight: bold;">$1</strong>');
  
  // 이탤릭 (*)
  html = html.replace(/\*(.*?)\*/g, '<em style="font-style: italic;">$1</em>');
  
  // 줄바꿈
  html = html.replace(/\n/g, '<br/>');
  
  // 리스트 항목 (-)
  html = html.replace(/^- (.+)$/gm, '<div style="margin: 4px 0; padding-left: 16px;">• $1</div>');
  
  // 번호 리스트 (1.)
  html = html.replace(/^(\d+)\. (.+)$/gm, '<div style="margin: 4px 0; padding-left: 16px;">$1. $2</div>');

  return html;
};

// 테마 타입 정의
type Theme = 'kakao' | 'telegram' | 'line';

// 테마별 스타일 설정
const themes = {
  kakao: {
    name: '카카오톡',
    icon: '💛',
    gradient: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
    headerBg: '#FFE812',
    headerColor: '#3C1E1E',
    chatBg: '#F7F7F7',
    userBubble: '#FFE812',
    aiBubble: '#fff',
    aiAvatar: '🤖',
    userAvatar: '👤',
    inputBg: '#f8f8f8',
    buttonBg: '#FFE812'
  },
  telegram: {
    name: '텔레그램',
    icon: '✈️',
    gradient: 'linear-gradient(135deg, #2AABEE 0%, #229ED9 100%)',
    headerBg: '#2AABEE',
    headerColor: '#fff',
    chatBg: '#ffffff',
    userBubble: '#2AABEE',
    aiBubble: '#f1f1f2',
    aiAvatar: '🤖',
    userAvatar: '👤',
    inputBg: '#ffffff',
    buttonBg: '#2AABEE'
  },
  line: {
    name: '라인',
    icon: '💚',
    gradient: 'linear-gradient(135deg, #00C300 0%, #00B900 100%)',
    headerBg: '#00C300',
    headerColor: '#fff',
    chatBg: '#ffffff',
    userBubble: '#00C300',
    aiBubble: '#f0f0f0',
    aiAvatar: '🤖',
    userAvatar: '👤',
    inputBg: '#f8f8f8',
    buttonBg: '#00C300'
  }
};

export default function Home() {
  const [messages, setMessages] = useState<{ role: string; text: string }[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [currentTheme, setCurrentTheme] = useState<Theme>('kakao');
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // 메시지가 업데이트될 때마다 스크롤을 아래로 이동
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const sendMessage = async () => {
    if (!input.trim()) return;
    const userMessage = { role: "user", text: input };
    setMessages((prev) => [...prev, userMessage]);
    setInput("");
    setLoading(true);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: input }),
      });
      if (!res.body) throw new Error("No response body");
      const reader = res.body.getReader();
      let aiText = "";
      let buffer = "";
      let done = false;
      const decoder = new TextDecoder('utf-8', { stream: true });
      
      while (!done) {
        const { value, done: doneReading } = await reader.read();
        done = doneReading;
        if (value) {
          buffer += decoder.decode(value, { stream: !doneReading });
          
          // 스트림 데이터를 안전하게 파싱
          let startIndex = 0;
          while (true) {
            const openBrace = buffer.indexOf('{', startIndex);
            if (openBrace === -1) break;
            
            let braceCount = 0;
            let endIndex = openBrace;
            
            // 완전한 JSON 객체 찾기
            for (let i = openBrace; i < buffer.length; i++) {
              if (buffer[i] === '{') braceCount++;
              if (buffer[i] === '}') braceCount--;
              if (braceCount === 0) {
                endIndex = i;
                break;
              }
            }
            
            if (braceCount === 0) {
              // 완전한 JSON 객체 발견
              const jsonStr = buffer.substring(openBrace, endIndex + 1);
              try {
                const data = JSON.parse(jsonStr);
                if (data.candidates && data.candidates[0] && data.candidates[0].content && data.candidates[0].content.parts) {
                  const text = data.candidates[0].content.parts[0]?.text || '';
                  aiText += text;
                }
              } catch (e) {
                console.error('JSON 파싱 오류:', e, 'JSON:', jsonStr);
              }
              startIndex = endIndex + 1;
            } else {
              // 불완전한 JSON, 다음 청크를 기다림
              buffer = buffer.substring(openBrace);
              break;
            }
          }
          
          if (startIndex > 0 && startIndex < buffer.length) {
            buffer = buffer.substring(startIndex);
          }
          
          setMessages((prev) => {
            // 마지막 메시지가 assistant면 덮어쓰기, 아니면 새로 추가
            if (prev[prev.length - 1]?.role === "assistant") {
              return [...prev.slice(0, -1), { role: "assistant", text: aiText }];
            } else {
              return [...prev, { role: "assistant", text: aiText }];
            }
          });
        }
      }
    } catch (e) {
      setMessages((prev) => [...prev, { role: "assistant", text: "[에러] 답변을 가져올 수 없습니다." }]);
    } finally {
      setLoading(false);
    }
  };

  const theme = themes[currentTheme];

  return (
    <div style={{ 
      height: "100vh", 
      background: theme.gradient,
      display: "flex",
      justifyContent: "center",
      alignItems: "center",
      fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif"
    }}>
      <main style={{ 
        width: "100%", 
        maxWidth: 420, 
        height: "90vh", 
        background: "#fff", 
        borderRadius: 20, 
        boxShadow: "0 20px 40px rgba(0,0,0,0.1)",
        display: "flex",
        flexDirection: "column",
        overflow: "hidden",
        position: "relative"
      }}>
        {/* 테마 선택 버튼들 */}
        <div style={{
          position: "absolute",
          top: "10px",
          right: "10px",
          display: "flex",
          gap: "5px",
          zIndex: 10
        }}>
          {Object.entries(themes).map(([key, themeData]) => (
            <button
              key={key}
              onClick={() => setCurrentTheme(key as Theme)}
              style={{
                width: "30px",
                height: "30px",
                borderRadius: "50%",
                border: currentTheme === key ? "2px solid #fff" : "1px solid rgba(255,255,255,0.5)",
                background: currentTheme === key ? "rgba(255,255,255,0.9)" : "rgba(255,255,255,0.6)",
                cursor: "pointer",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: "12px",
                transition: "all 0.2s"
              }}
              title={themeData.name}
            >
              {themeData.icon}
            </button>
          ))}
        </div>

        {/* 헤더 */}
        <div style={{ 
          background: theme.headerBg, 
          padding: "20px", 
          textAlign: "center",
          borderRadius: "20px 20px 0 0",
          boxShadow: "0 2px 10px rgba(0,0,0,0.1)"
        }}>
          <h2 style={{ 
            margin: 0, 
            color: theme.headerColor, 
            fontSize: "18px", 
            fontWeight: "bold" 
          }}>
            🤖 Gemini AI - {theme.name}
          </h2>
        </div>

        {/* 채팅 영역 */}
        <div style={{ 
          flex: 1, 
          overflowY: "auto", 
          padding: "20px", 
          background: theme.chatBg
        }}>
          {messages.map((msg, i) => (
            <div key={i} style={{ 
              display: "flex", 
              justifyContent: msg.role === "user" ? "flex-end" : "flex-start",
              marginBottom: "12px"
            }}>
              {msg.role === "assistant" && (
                <div style={{
                  width: "32px",
                  height: "32px",
                  borderRadius: "50%",
                  background: theme.headerBg,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  marginRight: "8px",
                  fontSize: "14px",
                  flexShrink: 0
                }}>
                  {theme.aiAvatar}
                </div>
              )}
              <div style={{
                background: msg.role === "user" ? theme.userBubble : theme.aiBubble,
                padding: "12px 16px",
                borderRadius: msg.role === "user" ? "18px 18px 4px 18px" : "18px 18px 18px 4px",
                maxWidth: "70%",
                wordBreak: "break-word",
                fontSize: "14px",
                lineHeight: "1.4",
                color: msg.role === "user" && currentTheme === 'kakao' ? "#333" : msg.role === "user" ? "#fff" : "#333",
                boxShadow: "0 2px 8px rgba(0,0,0,0.1)",
                position: "relative"
              }}>
                {msg.role === "assistant" ? (
                  <div dangerouslySetInnerHTML={{ __html: renderMarkdown(msg.text) }} />
                ) : (
                  msg.text
                )}
              </div>
              {msg.role === "user" && (
                <div style={{
                  width: "32px",
                  height: "32px",
                  borderRadius: "50%",
                  background: theme.headerBg,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  marginLeft: "8px",
                  fontSize: "14px",
                  flexShrink: 0
                }}>
                  {theme.userAvatar}
                </div>
              )}
            </div>
          ))}
          {loading && (
            <div style={{ 
              display: "flex", 
              justifyContent: "flex-start",
              marginBottom: "12px"
            }}>
              <div style={{
                width: "32px",
                height: "32px",
                borderRadius: "50%",
                background: theme.headerBg,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                marginRight: "8px",
                fontSize: "14px"
              }}>
                {theme.aiAvatar}
              </div>
              <div style={{
                background: theme.aiBubble,
                padding: "12px 16px",
                borderRadius: "18px 18px 18px 4px",
                boxShadow: "0 2px 8px rgba(0,0,0,0.1)",
                display: "flex",
                alignItems: "center",
                gap: "4px"
              }}>
                <div style={{
                  width: "8px",
                  height: "8px",
                  borderRadius: "50%",
                  background: "#ccc",
                  animation: "typing 1.4s infinite ease-in-out"
                }}></div>
                <div style={{
                  width: "8px",
                  height: "8px",
                  borderRadius: "50%",
                  background: "#ccc",
                  animation: "typing 1.4s infinite ease-in-out 0.2s"
                }}></div>
                <div style={{
                  width: "8px",
                  height: "8px",
                  borderRadius: "50%",
                  background: "#ccc",
                  animation: "typing 1.4s infinite ease-in-out 0.4s"
                }}></div>
              </div>
            </div>
          )}
          <div ref={messagesEndRef} />
        </div>

        {/* 입력 영역 */}
        <div style={{ 
          padding: "20px", 
          background: "#fff",
          borderTop: "1px solid #eee"
        }}>
          <div style={{ 
            display: "flex", 
            gap: "12px",
            alignItems: "flex-end"
          }}>
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter" && !loading) sendMessage(); }}
              placeholder="메시지를 입력하세요..."
              style={{ 
                flex: 1, 
                padding: "12px 16px", 
                borderRadius: "20px", 
                border: "2px solid #f0f0f0",
                fontSize: "14px",
                outline: "none",
                transition: "border-color 0.2s",
                background: theme.inputBg
              }}
              disabled={loading}
              onFocus={(e) => e.target.style.borderColor = theme.buttonBg}
              onBlur={(e) => e.target.style.borderColor = "#f0f0f0"}
            />
            <button
              onClick={sendMessage}
              disabled={loading || !input.trim()}
              style={{ 
                width: "44px",
                height: "44px",
                borderRadius: "50%", 
                background: loading || !input.trim() ? "#ccc" : theme.buttonBg,
                color: currentTheme === 'kakao' ? "#333" : "#fff",
                border: "none",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: "18px",
                cursor: loading || !input.trim() ? "not-allowed" : "pointer",
                transition: "all 0.2s",
                boxShadow: "0 2px 8px rgba(0,0,0,0.1)"
              }}
              onMouseOver={(e) => {
                if (!loading && input.trim()) {
                  e.target.style.transform = "scale(1.05)";
                }
              }}
              onMouseOut={(e) => {
                e.target.style.transform = "scale(1)";
              }}
            >
              {loading ? "⏳" : "📤"}
            </button>
          </div>
        </div>
      </main>


    </div>
  );
}
