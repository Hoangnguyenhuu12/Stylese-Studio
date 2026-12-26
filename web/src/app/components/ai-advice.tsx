"use client";
import { useEffect, useRef, useState } from "react";
import { localAiReady, readAdvice, type AdviceRequest } from "@/lib/local-ai";

type Props = { request: AdviceRequest; label: string; /** What the advice is about, for screen readers. */ about: string };

/** Starts over when the outfit or item changes, so old advice never sits under new clothes. */
export function AiAdvice(props: Props) {
  return <Advice key={JSON.stringify(props.request)} {...props} />;
}

/** A button that asks the model on this computer. Shows nothing while that model is off. */
function Advice({ request, label, about }: Props) {
  const vi = request.language === "vi";
  const [ready, setReady] = useState(false);
  const [state, setState] = useState<"idle" | "busy" | "done" | "failed">("idle");
  const [text, setText] = useState("");
  const running = useRef<AbortController>(undefined);

  useEffect(() => {
    let gone = false;
    const check = () => { void localAiReady().then((on) => { if (!gone) setReady(on); }); };
    check();
    // The user may switch the model on or off in another window.
    window.addEventListener("focus", check);
    return () => { gone = true; window.removeEventListener("focus", check); running.current?.abort(); };
  }, []);

  async function ask() {
    const control = running.current = new AbortController();
    setState("busy"); setText("");
    try { await readAdvice(request, setText, control.signal); setState("done"); }
    catch { if (!control.signal.aborted) setState("failed"); }
  }

  if (!ready && state === "idle") return null;
  return <div className="ai-advice">
    {(state === "idle" || state === "failed") && <button type="button" className="look-action" aria-label={`${label}: ${about}`} onClick={ask}>{state === "failed" ? (vi ? "Hỏi AI lại" : "Ask the AI again") : label}</button>}
    {text && <p aria-hidden={state === "busy"}>{text}</p>}
    <p className="ai-note" role="status">{state === "busy" ? (vi ? "AI trên máy bạn đang viết. Lần đầu có thể mất khoảng nửa phút." : "The AI on your computer is writing. The first time can take half a minute.")
      : state === "done" ? (vi ? "AI trên máy bạn viết, có thể sai." : "Written by the AI on your computer. It can be wrong.")
      : state === "failed" ? (vi ? "AI dừng giữa chừng. Kiểm tra xem AI trên máy còn bật không nhé." : "The AI stopped. Check that it is still running on your computer.") : ""}</p>
  </div>;
}
