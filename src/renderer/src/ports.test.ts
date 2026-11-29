import { describe, expect, it } from 'vitest'
import type { PortInfo } from '../../shared/types'
import { addressLabel, plainStopError, projectName, stopTitle } from './ports'

const row = (over: Partial<PortInfo>): PortInfo => ({
  port: 3000,
  address: '*',
  pid: 42,
  process: 'node',
  command: 'node server.js',
  ...over
})

describe('addressLabel', () => {
  it('names wildcard addresses as all interfaces', () => {
    expect(addressLabel('*')).toBe('all interfaces')
    expect(addressLabel('[::]')).toBe('all interfaces')
    expect(addressLabel('0.0.0.0')).toBe('all interfaces')
  })

  it('names loopback addresses as this Mac only', () => {
    expect(addressLabel('127.0.0.1')).toBe('this Mac only')
    expect(addressLabel('[::1]')).toBe('this Mac only')
  })

  it('shows any other address as it is', () => {
    expect(addressLabel('192.168.1.20')).toBe('192.168.1.20')
  })
})

describe('projectName', () => {
  it('takes the last folder, with or without a trailing slash', () => {
    expect(projectName('/Users/me/code/shop')).toBe('shop')
    expect(projectName('/Users/me/code/shop/')).toBe('shop')
  })

  it('keeps the root as it is', () => {
    expect(projectName('/')).toBe('/')
  })
})

describe('stopTitle', () => {
  it('names the program and pid when it holds one port', () => {
    // Arrange
    const ports = [row({}), row({ pid: 7, port: 5432, process: 'postgres' })]

    // Act
    const title = stopTitle(ports[0], ports)

    // Assert
    expect(title).toBe('Stops node (pid 42)')
  })

  it('lists the other ports the same program holds', () => {
    // Arrange
    const ports = [row({}), row({ port: 3001 }), row({ port: 9229 })]

    // Act
    const title = stopTitle(ports[1], ports)

    // Assert
    expect(title).toBe('Stops node (pid 42), which also holds :3000, :9229')
  })
})

describe('plainStopError', () => {
  it("strips Electron's remote-method prefix", () => {
    const err = new Error("Error invoking remote method 'ports:stop': Error: That program is gone.")
    expect(plainStopError(err)).toBe('That program is gone.')
  })

  it('falls back when nothing is left', () => {
    expect(plainStopError(new Error('Error: '))).toBe("Couldn't stop that program.")
  })
})
