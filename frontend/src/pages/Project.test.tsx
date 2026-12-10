// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it } from 'vitest'
import App from '../App'
import { getTodoItems, increments, problem } from '../content/project'

// PROJECT 화면(/project) 테스트.
//  - /project 라우트가 PROJECT 화면을 렌더하는지
//  - 상단 메뉴에 PROJECT 링크가 있는지
//  - "작성 필요" 항목이 project.ts(getTodoItems)에서 오는지(지어내지 않음)

function renderApp(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  )
}

describe('PROJECT 화면', () => {
  afterEach(() => cleanup())

  it('/project 진입 시 섹션 목차와 7개 섹션을 렌더한다', () => {
    renderApp('/project')
    expect(screen.getByTestId('project-toc')).toBeTruthy()
    // 섹션 제목(앵커 id) 존재 확인.
    for (const id of ['problem', 'features', 'increments', 'aws', 'sprint', 'quality', 'team']) {
      expect(document.getElementById(id)).toBeTruthy()
    }
    // AWS 구성도(SVG) 렌더.
    expect(screen.getByTestId('aws-diagram')).toBeTruthy()
  })

  it('상단 메뉴에 PROJECT 링크가 있고 /project 로 간다', () => {
    renderApp('/')
    const nav = document.querySelector('nav')
    expect(nav).toBeTruthy()
    const link = within(nav as HTMLElement).getByRole('link', { name: /project/i }) as HTMLAnchorElement
    expect(link.getAttribute('href')).toBe('/project')
  })

  it('저장소 근거가 있는 사실(태그라인·커밋)을 표시한다', () => {
    renderApp('/project')
    // README 기반 한 줄 소개.
    expect(screen.getByText(problem.tagline)).toBeTruthy()
    // Increment 근거 커밋 해시가 화면에 보인다(지어낸 게 아니라 git log 근거).
    expect(screen.getByText(/04defa6/)).toBeTruthy()
    expect(screen.getByText(/f75387f/)).toBeTruthy()
  })

  it('"작성 필요" 항목이 project.ts(getTodoItems)에서 온 개수와 일치한다', () => {
    renderApp('/project')
    const checklist = screen.getByTestId('todo-checklist')
    const items = within(checklist).getAllByRole('listitem')
    expect(items.length).toBe(getTodoItems().length)
    // 체크리스트가 비어 있지 않다(채워야 할 항목이 실제로 있다).
    expect(items.length).toBeGreaterThan(0)
  })

  it('팀원 카드는 전부 "작성 필요" 배지로 렌더된다(이름 등을 지어내지 않음)', () => {
    renderApp('/project')
    const cards = screen.getAllByTestId('team-card')
    expect(cards.length).toBeGreaterThan(0)
    // 각 팀원 카드 안에 작성 필요 배지가 있다.
    for (const card of cards) {
      expect(within(card).getAllByTestId('todo-field').length).toBeGreaterThan(0)
    }
  })
})

describe('project.ts 콘텐츠 정직성', () => {
  it('Increment 단계마다 피드백은 작성 필요(TODO)로 남아 있다', () => {
    for (const inc of increments) {
      expect(inc.feedback.status).toBe('작성 필요')
    }
  })

  it('getTodoItems 는 섹션·힌트를 가진 항목들을 돌려준다', () => {
    const items = getTodoItems()
    for (const it of items) {
      expect(typeof it.section).toBe('string')
      expect(it.hint.length).toBeGreaterThan(0)
    }
  })
})
