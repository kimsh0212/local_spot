"use client";

import { useEffect, useRef, useState } from "react";

// 카카오맵 JavaScript SDK 중 여기서 쓰는 부분만 타입 정의
interface KakaoLatLng {
  getLat(): number;
  getLng(): number;
}
interface KakaoMap {
  setCenter(latlng: KakaoLatLng): void;
  panTo(latlng: KakaoLatLng): void;
}
interface KakaoMarker {
  setPosition(latlng: KakaoLatLng): void;
  getPosition(): KakaoLatLng;
}
interface KakaoMaps {
  load(callback: () => void): void;
  LatLng: new (lat: number, lng: number) => KakaoLatLng;
  Map: new (container: HTMLElement, options: { center: KakaoLatLng; level: number }) => KakaoMap;
  Marker: new (options: { position: KakaoLatLng; map: KakaoMap; draggable?: boolean }) => KakaoMarker;
  event: {
    addListener(target: unknown, type: string, handler: (e?: { latLng: KakaoLatLng }) => void): void;
  };
}
declare global {
  interface Window {
    kakao?: { maps: KakaoMaps };
  }
}

let sdkPromise: Promise<KakaoMaps> | null = null;

function loadKakaoMaps(appKey: string): Promise<KakaoMaps> {
  if (sdkPromise) return sdkPromise;
  sdkPromise = new Promise((resolve, reject) => {
    const done = () => window.kakao!.maps.load(() => resolve(window.kakao!.maps));
    if (window.kakao?.maps) return done();
    const script = document.createElement("script");
    script.src = `https://dapi.kakao.com/v2/maps/sdk.js?appkey=${appKey}&autoload=false`;
    script.async = true;
    script.onload = done;
    script.onerror = () => {
      sdkPromise = null;
      reject(new Error("카카오맵을 불러오지 못했습니다."));
    };
    document.head.appendChild(script);
  });
  return sdkPromise;
}

/** 지도에서 핀을 드래그하거나 지도를 눌러 위치를 조정한다. onChange 가 없으면 보기 전용. */
export function KakaoMapPicker({
  appKey,
  lat,
  lng,
  onChange,
}: {
  appKey: string | undefined;
  lat: number;
  lng: number;
  onChange?: (pos: { lat: number; lng: number }) => void;
}) {
  const editable = Boolean(onChange);
  const containerRef = useRef<HTMLDivElement>(null);
  const markerRef = useRef<KakaoMarker | null>(null);
  const mapRef = useRef<KakaoMap | null>(null);
  const mapsRef = useRef<KakaoMaps | null>(null);
  const onChangeRef = useRef(onChange);
  const initialPos = useRef({ lat, lng });
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  // 지도 생성 (한 번만)
  useEffect(() => {
    if (!appKey || !containerRef.current) return;
    let cancelled = false;

    loadKakaoMaps(appKey)
      .then((maps) => {
        if (cancelled || !containerRef.current) return;
        const center = new maps.LatLng(initialPos.current.lat, initialPos.current.lng);
        const map = new maps.Map(containerRef.current, { center, level: 3 });
        const marker = new maps.Marker({ position: center, map, draggable: editable });

        if (editable) {
          const emit = (p: KakaoLatLng) => onChangeRef.current?.({ lat: p.getLat(), lng: p.getLng() });
          maps.event.addListener(marker, "dragend", () => emit(marker.getPosition()));
          maps.event.addListener(map, "click", (e) => {
            if (!e) return;
            marker.setPosition(e.latLng);
            emit(e.latLng);
          });
        }

        mapsRef.current = maps;
        mapRef.current = map;
        markerRef.current = marker;
      })
      .catch((e: Error) => !cancelled && setError(e.message));

    return () => {
      cancelled = true;
    };
  }, [appKey, editable]);

  // 바깥에서 좌표가 바뀌면 핀과 지도 이동
  useEffect(() => {
    const maps = mapsRef.current;
    const marker = markerRef.current;
    if (!maps || !marker) return;
    const current = marker.getPosition();
    if (Math.abs(current.getLat() - lat) < 1e-7 && Math.abs(current.getLng() - lng) < 1e-7) return;
    const pos = new maps.LatLng(lat, lng);
    marker.setPosition(pos);
    mapRef.current?.panTo(pos);
  }, [lat, lng]);

  if (!appKey) {
    return (
      <p className="rounded-lg bg-zinc-100 p-3 text-xs text-zinc-500 dark:bg-zinc-900">
        지도를 표시하려면 NEXT_PUBLIC_KAKAO_JS_KEY 를 설정하세요. (좌표 {lat.toFixed(5)}, {lng.toFixed(5)})
      </p>
    );
  }

  return (
    <div>
      <div
        ref={containerRef}
        className="aspect-[4/3] w-full overflow-hidden rounded-lg bg-zinc-100 dark:bg-zinc-900"
      />
      {(editable || error) && (
        <p className="mt-1 text-xs text-zinc-500">
          {error ?? "핀을 드래그하거나 지도를 눌러 정확한 위치로 옮길 수 있어요."}
        </p>
      )}
    </div>
  );
}
