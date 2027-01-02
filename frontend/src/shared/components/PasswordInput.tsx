import { useState } from 'react'
import { Button, Form, InputGroup, type FormControlProps } from 'react-bootstrap'

type PasswordInputProps = Omit<FormControlProps, 'type'>

export function PasswordInput(props: PasswordInputProps) {
  const [visible, setVisible] = useState(false)
  const label = visible ? 'Masquer le mot de passe' : 'Afficher le mot de passe'

  return (
    <InputGroup className="password-input-group">
      <Form.Control {...props} type={visible ? 'text' : 'password'} />
      <Button
        aria-label={label}
        aria-pressed={visible}
        className="password-input-toggle"
        onClick={() => setVisible((current) => !current)}
        title={label}
        type="button"
        variant="outline-secondary"
      >
        <i aria-hidden="true" className={visible ? 'bi bi-eye-slash' : 'bi bi-eye'} />
      </Button>
    </InputGroup>
  )
}
