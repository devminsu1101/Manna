"use client";

import { Check, Copy, Download, EllipsisVertical, ExternalLink, Share, X } from "lucide-react";
import { useState, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { copyToClipboard } from "@/lib/clipboard";
import { chromeIntentUrl, isKakao, kakaoExternalUrl, type InstallPlatform } from "./install-guide";

type Props = {
  open: boolean;
  platform: InstallPlatform;
  canPrompt: boolean;
  onClose: () => void;
  onSnooze: () => void;
  onInstalled: () => void;
  onPrompt: () => void;
  preview?: boolean;
};

const iconClass = "mx-0.5 inline size-4 align-text-bottom";
/** iOS 공유 아이콘. 카카오톡의 메뉴와 Safari의 공유 버튼이 같은 모양이라 글자 옆에 그려 준다. */
const shareIcon = <Share aria-label="네모에서 위로 나가는 화살표 아이콘" className={iconClass} />;
const moreIcon = <EllipsisVertical aria-label="세로 점 세 개 아이콘" className={iconClass} />;

/** 카카오톡 밖 브라우저에서 보여 주는 홈 화면 추가 단계. 카카오톡 안에서는 쓰지 않는다. */
function instructions(platform: InstallPlatform, canPrompt: boolean): ReactNode[] {
  if (platform === "ios-safari") return [
    <>Safari의 공유({shareIcon}) 버튼을 누르세요.</>,
    "아래로 내려 ‘홈 화면에 추가’를 누르세요.",
  ];
  // 삼성 인터넷으로 설치하면 최근 갤럭시에서 알림 허용이 멈춘다. 설치 버튼(canPrompt)이 있어도 Chrome으로 보낸다.
  if (platform === "android-samsung") return [
    "삼성 인터넷으로 설치하면 알림을 받을 수 없어요. 아래 ‘Chrome으로 열기’를 누르세요.",
    "Chrome에서 로그인한 뒤 나오는 안내대로 설치하세요.",
  ];
  if (canPrompt) return ["아래 ‘만나 설치하기’를 누르고 설치를 승인하세요."];
  if (platform === "android-chrome") return [
    <>Chrome 메뉴({moreIcon})에서 ‘앱 설치’ 또는 ‘홈 화면에 추가’를 누르세요.</>,
    "화면에 나오는 설치 확인을 완료하세요.",
  ];
  return ["휴대폰의 Safari 또는 인터넷 앱에서 이 페이지를 여세요.", "공유 또는 메뉴에서 ‘홈 화면에 추가’를 선택하세요."];
}

export function InstallGuideSheet({ open, platform, canPrompt, onClose, onSnooze, onInstalled, onPrompt, preview = false }: Props) {
  const [copied, setCopied] = useState(false);
  const kakao = isKakao(platform);
  const ios = platform === "ios-kakao";
  // 갤럭시는 기본 인터넷 앱(대부분 삼성 인터넷) 대신 Chrome으로 보낸다(chromeIntentUrl 주석).
  const browser = ios ? "Safari" : "Chrome";
  const steps = instructions(platform, canPrompt);
  const samsung = platform === "android-samsung";
  const showPrompt = canPrompt && platform.startsWith("android") && !kakao && !samsung;
  // 서버에서 미리 그릴 때는 window가 없다. 시트가 닫혀 있어도 이 줄은 실행되므로 꼭 확인한다.
  const href = preview || typeof window === "undefined" ? undefined : window.location.href;

  async function copyLink() {
    // 클릭 제스처 안에서 바로 호출해야 iOS가 클립보드를 허용한다.
    const ok = await copyToClipboard(window.location.href);
    setCopied(ok);
  }

  return (
    <Sheet open={open} onOpenChange={(next) => { if (!next) onClose(); }}>
      <SheetContent side="bottom" showCloseButton={false} className="max-h-[85dvh] gap-0 overflow-y-auto rounded-t-3xl px-5 pt-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:mx-auto sm:max-w-md">
        <Button variant="ghost" size="icon" className="absolute top-4 right-4" aria-label="설치 안내 닫기" onClick={onClose}>
          <X className="size-5" />
        </Button>
        <div className="mb-3 flex size-12 items-center justify-center rounded-2xl bg-surface-warm text-primary">
          {kakao ? <ExternalLink className="size-6" /> : <Download className="size-6" />}
        </div>
        {kakao ? (
          // 카카오톡 안: 설치 얘기는 하지 않고 밖으로 나가는 것만 안내한다. 로그인·홈 화면 추가는 나간 뒤의 일이다.
          <>
            <SheetHeader className="p-0 pr-8">
              <SheetTitle className="text-lg font-bold">{browser}에서 열어 주세요</SheetTitle>
              <SheetDescription>카카오톡 안에서는 로그인이 번거롭고 유지되지 않아요</SheetDescription>
            </SheetHeader>
            <Button asChild variant="warm" size="block" className="mt-5">
              <a href={href && (ios ? kakaoExternalUrl(href) : chromeIntentUrl(href))}>
                <ExternalLink className="size-4" /> {browser}로 열기
              </a>
            </Button>
            <div className="mt-4 rounded-xl bg-muted p-3 text-sm leading-6 text-foreground/70">
              <p>
                버튼이 안 되면 카카오톡 화면의 메뉴({ios ? shareIcon : moreIcon})에서 ‘{ios ? "Safari로 열기" : "기본 인터넷 앱으로 열기"}’를 누르세요.
                {!ios && " 그다음 열린 화면의 ‘Chrome으로 열기’를 누르면 돼요."}
              </p>
              <Button variant="outline" size="sm" className="mt-2 gap-1.5" onClick={copyLink}>
                {copied ? <Check /> : <Copy />}
                {copied ? "현재 링크를 복사했어요" : "현재 링크 복사하기"}
              </Button>
              <p className="mt-2 text-xs">메뉴가 안 보이면 복사한 링크를 {browser}에 붙여 넣으세요.</p>
            </div>
            <div className="mt-5 flex justify-end border-t border-border pt-4">
              <Button variant="outline" onClick={onSnooze}>오늘 안 보기</Button>
            </div>
          </>
        ) : (
          <>
            <SheetHeader className="p-0 pr-8">
              <SheetTitle className="text-lg font-bold">만나를 홈 화면에 추가해 보세요</SheetTitle>
              <SheetDescription>아이콘을 눌러 바로 기도하러 올 수 있어요</SheetDescription>
            </SheetHeader>

            <ol className="mt-5 space-y-3">
              {steps.map((step, index) => (
                <li key={index} className="flex items-start gap-3 text-sm leading-6 text-foreground">
                  <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-surface-warm text-xs font-bold text-primary">{index + 1}</span>
                  <span>{step}</span>
                </li>
              ))}
              <li className="flex items-start gap-3 text-sm leading-6 text-foreground">
                <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-surface-warm text-primary"><Check className="size-3.5" /></span>
                <span>홈 화면의 만나 아이콘으로 앱처럼 사용하세요.</span>
              </li>
            </ol>

            {showPrompt && (
              <Button variant="warm" size="block" className="mt-6" onClick={onPrompt}>
                <Download className="size-4" /> 만나 설치하기
              </Button>
            )}
            {samsung && (
              <Button asChild variant="warm" size="block" className="mt-6">
                <a href={href && chromeIntentUrl(href)}>
                  <ExternalLink className="size-4" /> Chrome으로 열기
                </a>
              </Button>
            )}
            {preview && showPrompt && <p className="mt-2 text-center text-xs text-foreground/50">미리보기에서는 설치 버튼이 동작하지 않습니다.</p>}
            <div className="mt-5 flex items-center justify-between gap-2 border-t border-border pt-4">
              <Button variant="ghost" onClick={onInstalled}>이미 설치했어요</Button>
              <Button variant="outline" onClick={onSnooze}>오늘 안 보기</Button>
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
