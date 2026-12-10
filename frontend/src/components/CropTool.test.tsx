// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import CropTool from './CropTool'

// CropTool 오버레이 기준점 회귀 테스트.
//
// 버그: 선택 사각형(crop-selection)의 좌표는 img 기준(toLocalPoint 가
// img.getBoundingClientRect 사용)인데, 예전에는 오버레이가 crop-surface 컨테이너
// 기준 absolute 로 그려져, 이미지가 가운데 정렬되면(이미지가 컨테이너보다 좁을 때)
// 상자가 이미지 왼쪽 바깥으로 어긋났다.
//
// 수정: img 와 오버레이를 하나의 relative 래퍼(crop-image-wrap)로 감싸, 오버레이의
// absolute 기준점이 이미지 좌상단과 일치하게 했다. 아래 테스트는 "오버레이가
// 이미지와 같은 래퍼 안에 있고 컨테이너 직속이 아니다"라는 DOM 구조를 검증한다.
// (jsdom 은 실제 레이아웃을 계산하지 않으므로 픽셀 대신 기준점 공유 구조를 검증한다.)

// jsdom 은 createObjectURL/revokeObjectURL 을 제공하지 않으므로 스텁한다.
beforeEach(() => {
  if (!('createObjectURL' in URL)) {
    // @ts-expect-error jsdom 환경 보강
    URL.createObjectURL = () => 'blob:mock'
  } else {
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:mock')
  }
  if (!('revokeObjectURL' in URL)) {
    // @ts-expect-error jsdom 환경 보강
    URL.revokeObjectURL = () => {}
  } else {
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {})
  }
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

function makeFile(): File {
  return new File([new Uint8Array([1, 2, 3])], 'photo.png', { type: 'image/png' })
}

/**
 * 이미지가 컨테이너보다 좁은 상황을 흉내 낸다.
 * - 컨테이너(crop-surface): 폭 400, 좌상단 x=0
 * - 이미지(img): 폭 200, 가운데 정렬되어 x=100 에서 시작(좌우 여백 100씩)
 * 이 좌표차(100px)가 예전 버그에서 오버레이를 이미지 바깥으로 밀어내던 값이다.
 */
function stubNarrowImageLayout() {
  const img = screen.getByAltText(/photo|크롭할 이미지/) as HTMLImageElement
  Object.defineProperty(img, 'naturalWidth', { value: 200, configurable: true })
  Object.defineProperty(img, 'naturalHeight', { value: 200, configurable: true })
  img.getBoundingClientRect = () =>
    ({ left: 100, top: 0, width: 200, height: 200, right: 300, bottom: 200, x: 100, y: 0, toJSON: () => {} }) as DOMRect

  const surface = screen.getByTestId('crop-surface')
  surface.getBoundingClientRect = () =>
    ({ left: 0, top: 0, width: 400, height: 200, right: 400, bottom: 200, x: 0, y: 0, toJSON: () => {} }) as DOMRect

  return { img, surface }
}

describe('CropTool 오버레이 기준점', () => {
  it('오버레이는 crop-surface 가 아니라 이미지 래퍼(crop-image-wrap) 안에 있어 이미지와 기준점을 공유한다', () => {
    render(<CropTool file={makeFile()} onCropComplete={() => {}} />)

    const { img, surface } = stubNarrowImageLayout()
    // 이미지 로드 완료 → 드래그 활성화
    fireEvent.load(img)

    // 이미지 영역 내부에서 드래그해 선택 사각형을 만든다(클라이언트 좌표).
    // 이미지는 clientX 100~300 범위에 있다. 120~220 을 드래그.
    fireEvent.pointerDown(surface, { clientX: 120, clientY: 20, pointerId: 1 })
    fireEvent.pointerMove(surface, { clientX: 220, clientY: 120, pointerId: 1 })
    fireEvent.pointerUp(surface, { clientX: 220, clientY: 120, pointerId: 1 })

    const selection = screen.getByTestId('crop-selection')
    const wrap = screen.getByTestId('crop-image-wrap')

    // (1) 오버레이의 부모가 이미지 래퍼여야 한다(이미지와 형제 = 같은 기준점).
    expect(selection.parentElement).toBe(wrap)
    // (2) 래퍼 안에 img 와 오버레이가 함께 있어야 한다.
    expect(wrap.contains(img)).toBe(true)
    expect(wrap.contains(selection)).toBe(true)
    // (3) 오버레이가 crop-surface 의 '직속' 자식이면 예전 버그 구조다 → 아니어야 한다.
    const surfaceEl = screen.getByTestId('crop-surface')
    expect(Array.from(surfaceEl.children)).not.toContain(selection)
  })

  it('toLocalPoint 는 img 기준이므로, 이미지가 x=100 에서 시작해도 오버레이 left 는 이미지 좌상단 기준(여백 미포함) 값이다', () => {
    render(<CropTool file={makeFile()} onCropComplete={() => {}} />)

    const { img, surface } = stubNarrowImageLayout()
    fireEvent.load(img)

    // clientX 120 에서 시작 → 이미지 기준 x = 120 - 100 = 20 이어야 한다.
    fireEvent.pointerDown(surface, { clientX: 120, clientY: 20, pointerId: 1 })
    fireEvent.pointerMove(surface, { clientX: 220, clientY: 120, pointerId: 1 })
    fireEvent.pointerUp(surface, { clientX: 220, clientY: 120, pointerId: 1 })

    const selection = screen.getByTestId('crop-selection') as HTMLElement
    // left 는 이미지 좌상단(=래퍼 0,0) 기준 20px. 컨테이너 기준이었다면 120px 였을 것.
    // 이 20px 가 이미지 래퍼 안에서 이미지 위에 정확히 얹힌다는 의미다.
    expect(selection.style.left).toBe('20px')
    expect(selection.style.top).toBe('20px')
    expect(selection.style.width).toBe('100px')
    expect(selection.style.height).toBe('100px')
  })
})
