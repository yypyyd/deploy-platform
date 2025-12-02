/**
 * SSH 客户端 - 处理与远程服务器的连接和命令执行
 */

const Client = require('ssh2').Client;
const fs = require('fs');
const path = require('path');

class SSHClient {
  constructor(serverConfig) {
    this.config = serverConfig;
    this.client = null;
    this.connected = false;
  }

  /**
   * 连接到远程服务器
   */
  async connect() {
    return new Promise((resolve, reject) => {
      this.client = new Client();

      const connectConfig = {
        host: this.config.host,
        port: this.config.port || 22,
        username: this.config.username,
        readyTimeout: 30000
      };

      // 使用密码认证
      if (this.config.password) {
        connectConfig.password = this.config.password;
      } else {
        return reject(new Error('必须提供密码'));
      }

      this.client.on('ready', () => {
        this.connected = true;
        resolve();
      });

      this.client.on('error', (err) => {
        this.connected = false;
        reject(err);
      });

      this.client.connect(connectConfig);
    });
  }

  /**
   * 执行远程命令
   */
  async exec(command, options = {}) {
    return new Promise((resolve, reject) => {
      if (!this.connected) {
        return reject(new Error('未连接到服务器'));
      }

      let stdout = '';
      let stderr = '';

      this.client.exec(command, (err, stream) => {
        if (err) return reject(err);

        stream.on('close', (code, signal) => {
          resolve({
            code,
            signal,
            stdout,
            stderr,
            success: code === 0
          });
        });

        stream.on('data', (data) => {
          stdout += data.toString();
          if (options.onData) {
            options.onData(data.toString());
          }
        });

        stream.stderr.on('data', (data) => {
          stderr += data.toString();
          if (options.onError) {
            options.onError(data.toString());
          }
        });
      });
    });
  }

  /**
   * 上传文件到远程服务器
   */
  async uploadFile(localPath, remotePath) {
    return new Promise((resolve, reject) => {
      if (!this.connected) {
        return reject(new Error('未连接到服务器'));
      }

      this.client.sftp((err, sftp) => {
        if (err) return reject(err);

        const readStream = fs.createReadStream(localPath);
        const writeStream = sftp.createWriteStream(remotePath);

        writeStream.on('close', () => {
          sftp.end();
          resolve();
        });

        writeStream.on('error', (err) => {
          sftp.end();
          reject(err);
        });

        readStream.pipe(writeStream);
      });
    });
  }

  /**
   * 上传目录到远程服务器
   */
  async uploadDir(localDir, remoteDir) {
    return new Promise((resolve, reject) => {
      if (!this.connected) {
        return reject(new Error('未连接到服务器'));
      }

      this.client.sftp((err, sftp) => {
        if (err) {
          return reject(new Error(`SFTP 连接失败: ${err.message}`));
        }

        const uploadRecursive = (localPath, remotePath, isRootDir, callback) => {
          fs.stat(localPath, (err, stats) => {
            if (err) return callback(err);

            if (stats.isDirectory()) {
              // 对于非根目录，尝试创建目录
              if (!isRootDir) {
                sftp.mkdir(remotePath, (err) => {
                  // 错误代码 2 表示目录已存在，这是可以接受的
                  if (err && err.code !== 2) {
                    return callback(new Error(`创建目录失败 ${remotePath}: ${err.message}`));
                  }
                  processDirectory();
                });
              } else {
                // 根目录直接处理
                processDirectory();
              }

              function processDirectory() {
                fs.readdir(localPath, (err, files) => {
                  if (err) return callback(err);

                  let pending = files.length;
                  let hasError = false;

                  if (pending === 0) return callback();

                  files.forEach((file) => {
                    const localFile = path.join(localPath, file);
                    const remoteFile = `${remotePath}/${file}`;
                    uploadRecursive(localFile, remoteFile, false, (err) => {
                      if (hasError) return;
                      if (err) {
                        hasError = true;
                        return callback(err);
                      }
                      if (--pending === 0) callback();
                    });
                  });
                });
              }
            } else {
              const readStream = fs.createReadStream(localPath);
              const writeStream = sftp.createWriteStream(remotePath);

              let streamError = false;

              writeStream.on('close', () => {
                if (!streamError) callback();
              });

              writeStream.on('error', (err) => {
                streamError = true;
                callback(new Error(`上传文件失败 ${remotePath}: ${err.message}`));
              });

              readStream.on('error', (err) => {
                streamError = true;
                callback(new Error(`读取本地文件失败 ${localPath}: ${err.message}`));
              });

              readStream.pipe(writeStream);
            }
          });
        };

        uploadRecursive(localDir, remoteDir, true, (err) => {
          sftp.end();
          if (err) reject(err);
          else resolve();
        });
      });
    });
  }

  /**
   * 断开连接
   */
  disconnect() {
    if (this.client) {
      this.client.end();
      this.connected = false;
    }
  }
}

module.exports = SSHClient;
