import { html, nothing } from 'lit'
import { guard } from 'lit/directives/guard.js'
import type { Method, Property, Settings } from './types.ts'

function types(prop: Property) {
  return Array.isArray(prop.type) ? prop.type : [prop.type]
}

function validValue(prop: Property, value: unknown) {
  const allowed = types(prop)
  if (value === null) return allowed.includes('null')
  if (typeof value === 'number') {
    return Number.isFinite(value) &&
      (allowed.includes('number') || (allowed.includes('integer') && Number.isInteger(value)))
  }
  if (typeof value === 'string') {
    return allowed.includes('string') && value.length >= (prop.minLength ?? 0) &&
      (!prop.enum || prop.enum.includes(value))
  }
  return allowed.includes(typeof value)
}

export function validSettings(model: Method, params: Settings['method']) {
  const properties = model.schema.properties
  return Object.entries(params).every(([key, value]) =>
    key === 'name' ? value === model.name : Object.hasOwn(properties, key) && validValue(properties[key], value)
  )
}

export function modelSettings(model: Method, params: Settings['method'], update: () => void) {
  const fields = Object.entries(model.schema.properties).filter(([key, p]) =>
    key !== 'name' && !types(p).includes('object'))
  if (!fields.length) return nothing
  return html`<details>
    <summary>Method settings</summary>
    ${fields.map(([key, prop]) => {
      const allowed = types(prop)
      const choices = prop.enum ?? (allowed.includes('boolean') ? ['true', 'false'] : undefined)
      const numeric = allowed.includes('integer') || allowed.includes('number')
      const isNull = params[key] === null
      const set = (value: unknown) => {
        if (value === undefined) delete params[key]
        else params[key] = value
        update()
      }
      // Preserve partial input such as a minus sign while the browser edits a numeric value.
      return html`<div>
        <label>${key}
          ${choices
            ? html`<select ?disabled=${isNull} @change=${(event: Event) => {
                const value = (event.target as HTMLSelectElement).value
                set(allowed.includes('boolean') ? value === 'true' : value)
              }}>
                ${choices.map((v) =>
                  html`<option .selected=${v === String(params[key] ?? prop.default)}>${v}</option>`)}
              </select>`
            : html`<input
                type=${numeric ? 'number' : 'text'}
                step=${numeric ? (allowed.includes('integer') ? '1' : 'any') : nothing}
                minlength=${prop.minLength ?? nothing}
                placeholder=${String(prop.default ?? 'Default')}
                ?disabled=${isNull}
                .value=${guard([params, key, isNull], () => String(params[key] ?? ''))}
                @input=${(event: Event) => {
                  const input = event.target as HTMLInputElement
                  set(!input.value && !input.validity.badInput ? undefined :
                    numeric ? input.valueAsNumber : input.value)
                }}
              />`}
        </label>
        ${allowed.includes('null')
          ? html`<label class="null-parameter">
              <input type="checkbox" aria-label=${'Set ' + key + ' to null'}
                .checked=${isNull} @change=${() => set(isNull ? undefined : null)} />
              Set to null instead of using the default
            </label>`
          : nothing}
      </div>`
    })}
  </details>`
}
