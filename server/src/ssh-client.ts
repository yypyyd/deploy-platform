import { Client } from 'ssh2'
import * as fs from 'fs'
import * as path from 'path'

export interface ServerConfig {
  host: string
  port: number
  username: string
  password: string
}

export interface ExecResult {
  code: number
  signal: string | null
  stdout: string
  stderr: string
  success: boolean
}

export class SSHClient {
  private config: ServerConfig
  private client: Client | null = null
  private connected = false

  constructor(serverConfig: ServerConfig) {
    this.config = serverConfig
  }

  async connect(): Promise<void> {
    return new Promise((resolve, reject) => {
      this.client = new Client()

      const connectConfig = {
        host: this.config.host,
        port: this.config.port || 22,
        username: this.config.username,
        password: this.config.password,
        readyTimeout: 30000
      }

      this.client.on('ready', () => {
        this.connected = true
        resolve()
      })

      this.client.on('error', (err) => {
        this.connected = false
        reject(err)
      })

      this.client.connect(connectConfig)
    })
  }

  async exec(command: string): Promise<ExecResult> {
    return new Promise((resolve, reject) => {
      if (!this.connected || !this.client) {
        return reject(new Error('未连接到服务器'))
      }

      let stdout = ''
      let stderr = ''

      this.client.exec(command, (err, stream) => {
        if (err) return reject(err)

        stream.on('close', (code: number, signal: string | null) => {
          resolve({ code, signal, stdout, stderr, success: code === 0 })
        })

        stream.on('data', (data: Buffer) => {
          stdout += data.toString()
        })

        stream.stderr.on('data', (data: Buffer) => {
          stderr += data.toString()
        })
      })
    })
  }

  async uploadDir(localDir: string, remoteDir: string): Promise<void> {
    return new Promise((resolve, reject) => {
      if (!this.connected || !this.client) {
        return reject(new Error('未连接到服务器'))
      }

      this.client.sftp((err, sftp) => {
        if (err) return reject(new Error(`SFTP 连接失败: ${err.message}`))

        const uploadRecursive = (
          localPath: string,
          remotePath: string,
          isRootDir: boolean,
          callback: (err?: Error) => void
        ) => {
          fs.stat(localPath, (err, stats) => {
            if (err) return callback(err)

            if (stats.isDirectory()) {
              const processDirectory = () => {
                fs.readdir(localPath, (err, files) => {
                  if (err) return callback(err)

                  let pending = files.length
                  if (pending === 0) return callback()

                  let hasError = false
                  files.forEach((file) => {
                    const localFile = path.join(localPath, file)
                    const remoteFile = `${remotePath}/${file}`
                    uploadRecursive(localFile, remoteFile, false, (err) => {
                      if (hasError) return
                      if (err) {
                        hasError = true
                        return callback(err)
                      }
                      if (--pending === 0) callback()
                    })
                  })
                })
              }

              if (!isRootDir) {
                sftp.mkdir(remotePath, (err) => {
                  if (err && (err as any).code !== 4) {
                    // ignore "already exists" error
                  }
                  processDirectory()
                })
              } else {
                processDirectory()
              }
            } else {
              const readStream = fs.createReadStream(localPath)
              const writeStream = sftp.createWriteStream(remotePath)

              let streamError = false
              writeStream.on('close', () => {
                if (!streamError) callback()
              })
              writeStream.on('error', (err: Error) => {
                streamError = true
                callback(new Error(`上传文件失败 ${remotePath}: ${err.message}`))
              })
              readStream.on('error', (err) => {
                streamError = true
                callback(new Error(`读取本地文件失败 ${localPath}: ${err.message}`))
              })
              readStream.pipe(writeStream)
            }
          })
        }

        uploadRecursive(localDir, remoteDir, true, (err) => {
          sftp.end()
          if (err) reject(err)
          else resolve()
        })
      })
    })
  }

  disconnect(): void {
    if (this.client) {
      this.client.end()
      this.connected = false
    }
  }
}
