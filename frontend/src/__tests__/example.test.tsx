import { render, screen } from '@testing-library/react'
import '@testing-library/jest-dom'

// Example component for testing setup
function ExampleComponent() {
  return (
    <div>
      <h1>Laser Engraving Suite</h1>
      <p>Welcome to the box generator!</p>
    </div>
  )
}

describe('Example Test', () => {
  it('renders the example component', () => {
    render(<ExampleComponent />)

    const heading = screen.getByRole('heading', { name: /laser engraving suite/i })
    expect(heading).toBeInTheDocument()

    const welcome = screen.getByText(/welcome to the box generator/i)
    expect(welcome).toBeInTheDocument()
  })

  it('should pass this basic test', () => {
    expect(1 + 1).toBe(2)
  })

  it('should handle async operations', async () => {
    const promise = Promise.resolve('test value')
    const result = await promise
    expect(result).toBe('test value')
  })
})