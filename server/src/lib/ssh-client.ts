import { Client } from 'ssh2'
import * as fs from 'fs'
import * as path from 'path'

export interface ServerConfig {
  host: string
  port: number
  username: string
  password: string
}

export interface ExecOptions {
  onData?: (data: string) => void
  onError?: (data: string) => void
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

  /**
   * 连接到远程服务器
   */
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

  /**
   * 执行远程命令
   */
  async exec(command: string, options: ExecOptions = {}): Promise<ExecResult> {
    return new Promise((resolve, reject) => {
      if (!this.connected || !this.client) {
        return reject(new Error('未连接到服务器'))
      }

      let stdout = ''
      let stderr = ''

      this.client.exec(command, (err, stream) => {
        if (err) return reject(err)

        stream.on('close', (code: number, signal: string | null) => {
          resolve({
            code,
            signal,
            stdout,
            stderr,
            success: code === 0
          })
        })

        stream.on('data', (data: Buffer) => {
          const dataStr = data.toString()
          stdout += dataStr
          if (options.onData) {
            options.onData(dataStr)
          }
        })

        stream.stderr.on('data', (data: Buffer) => {
          const dataStr = data.toString()
          stderr += dataStr
          if (options.onError) {
            options.onError(dataStr)
          }
        })
      })
    })
  }

  /**
   * 上传文件到远程服务器
   */
  async uploadFile(localPath: string, remotePath: string): Promise<void> {
    return new Promise((resolve, reject) => {
      if (!this.connected || !this.client) {
        return reject(new Error('未连接到服务器'))
      }

      this.client.sftp((err, sftp) => {
        if (err) return reject(err)

        const readStream = fs.createReadStream(localPath)
        const writeStream = sftp.createWriteStream(remotePath)

        writeStream.on('close', () => {
          sftp.end()
          resolve()
        })

        writeStream.on('error', (err) => {
          sftp.end()
          reject(err)
        })

        readStream.pipe(writeStream)
      })
    })
  }

  /**
   * 上传目录到远程服务器
   */
  async uploadDir(localDir: string, remoteDir: string): Promise<void> {
    return new Promise((resolve, reject) => {
      if (!this.connected || !this.client) {
        return reject(new Error('未连接到服务器'))
      }

      this.client.sftp((err, sftp) => {
        if (err) {
          return reject(new Error(`SFTP 连接失败: ${err.message}`))
        }

        const uploadRecursive = (
          localPath: string,
          remotePath: string,
          isRootDir: boolean,
          callback: (err?: Error) => void
        ) => {
          fs.stat(localPath, (err, stats) => {
            if (err) return callback(err)

            if (stats.isDirectory()) {
              if (!isRootDir) {
                sftp.mkdir(remotePath, (err) => {
                  if (err && err.code !== 2) {
                    return callback(new Error(`创建目录失败 ${remotePath}: ${err.message}`))
                  }
                  processDirectory()
                })
              } else {
                processDirectory()
              }

              function processDirectory() {
                fs.readdir(localPath, (err, files) => {
                  if (err) return callback(err)

                  let pending = files.length
                  let hasError = false

                  if (pending === 0) return callback()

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
            } else {
              const readStream = fs.createReadStream(localPath)
              const writeStream = sftp.createWriteStream(remotePath)

              let streamError = false

              writeStream.on('close', () => {
                if (!streamError) callback()
              })

              writeStream.on('error', (err) => {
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

  /**
   * 断开连接
   */
  disconnect(): void {
    if (this.client) {
      this.client.end()
      this.connected = false
    }
  }
}
