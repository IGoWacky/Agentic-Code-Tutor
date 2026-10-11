import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import App from './App'

describe('App', () => {
  it('renders the project name and planned features', () => {
    render(<App />)

    expect(screen.getByRole('heading', { name: 'Agentic Coding Assistant' })).toBeInTheDocument()
    expect(screen.getByText('Debug code with clear explanations')).toBeInTheDocument()
  })
})
