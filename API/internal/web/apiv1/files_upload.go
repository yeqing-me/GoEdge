// Copyright 2026 YeqingKy. All rights reserved. https://github.com/yeqing-me/GoEdge

package apiv1

import (
	"io"
	"net/http"

	"github.com/TeaOSLab/EdgeCommon/pkg/rpc/pb"
	"github.com/gin-gonic/gin"
)

const fileUploadChunkSize = 512 * 1024

func handleFileUpload(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	fileHeader, err := c.FormFile("file")
	if err != nil || fileHeader == nil {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请选择要上传的文件")
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	ctx := adminRPCContext(c, rpcClient)
	file, err := fileHeader.Open()
	if err != nil {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "无法读取上传文件")
		return
	}
	defer func() { _ = file.Close() }()
	createResp, err := rpcClient.FileRPC().CreateFile(ctx, &pb.CreateFileRequest{
		Filename: fileHeader.Filename,
		Size:     fileHeader.Size,
		IsPublic: true,
		MimeType: fileHeader.Header.Get("Content-Type"),
	})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	var buf = make([]byte, fileUploadChunkSize)
	for {
		n, readErr := file.Read(buf)
		if n > 0 {
			if _, err := rpcClient.FileChunkRPC().CreateFileChunk(ctx, &pb.CreateFileChunkRequest{
				FileId: createResp.FileId,
				Data:   buf[:n],
			}); err != nil {
				respondRPCError(c, err)
				return
			}
		}
		if readErr != nil {
			if readErr == io.EOF {
				break
			}
			respondError(c, http.StatusBadRequest, errorCodeBadRequest, "上传文件读取失败："+readErr.Error())
			return
		}
	}
	if _, err := rpcClient.FileRPC().UpdateFileFinished(ctx, &pb.UpdateFileFinishedRequest{FileId: createResp.FileId}); err != nil {
		respondRPCError(c, err)
		return
	}
	respondOK(c, gin.H{"fileId": createResp.FileId, "filename": fileHeader.Filename, "size": fileHeader.Size})
}
