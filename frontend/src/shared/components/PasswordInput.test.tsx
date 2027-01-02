import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Form } from 'react-bootstrap'
import { afterEach, describe, expect, it } from 'vitest'
import { PasswordInput } from './PasswordInput'

describe('PasswordInput', () => {
  afterEach(cleanup)

  it('toggles password visibility when clicking the eye button', async () => {
    const user = userEvent.setup()

    render(
      <Form.Group controlId="test-password">
        <Form.Label>Mot de passe</Form.Label>
        <PasswordInput defaultValue="Secret123!" />
      </Form.Group>,
    )

    const input = screen.getByLabelText('Mot de passe') as HTMLInputElement
    expect(input.type).toBe('password')

    const showButton = screen.getByRole('button', { name: 'Afficher le mot de passe' })
    expect(showButton.getAttribute('aria-pressed')).toBe('false')

    await user.click(showButton)

    expect(input.type).toBe('text')
    const hideButton = screen.getByRole('button', { name: 'Masquer le mot de passe' })
    expect(hideButton.getAttribute('aria-pressed')).toBe('true')

    await user.click(hideButton)

    expect(input.type).toBe('password')
  })
})
