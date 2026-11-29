import { createServer, type AddressInfo } from 'node:net'
import { describe, expect, it } from 'vitest'
import type { PortInfo } from '../shared/types'
import { isStoppable, listPorts, parseLsof } from './ports'

const SAMPLE = [
  'p1698',
  'cpostgres',
  'f7',
  'n[::1]:5432',
  'f8',
  'n127.0.0.1:5432',
  'p4242',
  'cnode',
  'f21',
  'n*:3000',
  'f22',
  'n[::1]:5173',
  ''
].join('\n')

const port = (pid: number, n: number): PortInfo => ({
  port: n,
  address: '*',
  pid,
  process: 'node',
  command: 'node server.js'
})

describe('parseLsof', () => {
  it('reads every process block, one row per pid and port, sorted by port', () => {
    // Arrange
    const output = SAMPLE

    // Act
    const rows = parseLsof(output)

    // Assert
    expect(rows).toEqual([
      { pid: 4242, process: 'node', address: '*', port: 3000 },
      { pid: 4242, process: 'node', address: '[::1]', port: 5173 },
      { pid: 1698, process: 'postgres', address: '127.0.0.1', port: 5432 }
    ])
  })

  it('keeps the IPv4 or * address when the same port also listens on IPv6', () => {
    // Arrange
    const output = 'p7\ncdev\nf3\nn*:8080\nf4\nn[::]:8080\n'

    // Act
    const rows = parseLsof(output)

    // Assert
    expect(rows).toEqual([{ pid: 7, process: 'dev', address: '*', port: 8080 }])
  })

  it('keeps command names with spaces', () => {
    // Arrange
    const output = 'p13449\ncGoogle Chrome\nf29\nn127.0.0.1:9222\n'

    // Act
    const rows = parseLsof(output)

    // Assert
    expect(rows[0].process).toBe('Google Chrome')
  })

  it('returns nothing for empty output', () => {
    // Arrange
    const output = ''

    // Act
    const rows = parseLsof(output)

    // Assert
    expect(rows).toEqual([])
  })
})

describe('isStoppable', () => {
  const ports = [port(4242, 3000), port(1, 7000), port(process.pid, 9000)]

  it('allows a listed program', () => {
    expect(isStoppable(4242, ports)).toBe(true)
  })

  it('refuses a pid that is not on the list', () => {
    expect(isStoppable(5555, ports)).toBe(false)
  })

  it('refuses launchd and this process even when listed', () => {
    expect(isStoppable(1, ports)).toBe(false)
    expect(isStoppable(process.pid, ports)).toBe(false)
    expect(isStoppable(0, ports)).toBe(false)
  })
})

describe.runIf(process.platform === 'darwin')('listPorts on this Mac', () => {
  it('finds a server this test starts, with its folder and the session above it', async () => {
    // Arrange
    const server = createServer()
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
    const { port: mine } = server.address() as AddressInfo
    // stands in for an agent session: the parent of this test process
    const session = { sessionId: 's1', name: 'test runner', pid: process.ppid }

    try {
      // Act
      const ports = await listPorts([session])

      // Assert
      expect(Array.isArray(ports)).toBe(true)
      const row = ports.find((p) => p.port === mine)
      expect(row).toMatchObject({ pid: process.pid, address: '127.0.0.1' })
      expect(row?.process).toMatch(/node|vitest/i)
      expect(row?.command.length).toBeGreaterThan(0)
      expect(row?.command.length).toBeLessThanOrEqual(160)
      expect(row?.cwd).toBe(process.cwd())
      expect(row?.agent).toEqual({ sessionId: 's1', name: 'test runner' })
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()))
    }
  })
})
