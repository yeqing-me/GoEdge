// Copyright 2026 YeqingKy. All rights reserved. https://github.com/yeqing-me/GoEdge

package apiv1

import (
	"context"

	"github.com/TeaOSLab/EdgeAdmin/internal/rpc"
	"github.com/TeaOSLab/EdgeCommon/pkg/rpc/pb"
	"github.com/iwind/TeaGo/maps"
	"github.com/xlzd/gotp"
)

func updateUserOTPLogin(rpcClient *rpc.RPCClient, ctx context.Context, userId int64, otpOn bool) error {
	loginResp, err := rpcClient.LoginRPC().FindEnabledLogin(ctx, &pb.FindEnabledLoginRequest{
		UserId: userId,
		Type:   "otp",
	})
	if err != nil {
		return err
	}
	var otpLogin = loginResp.Login
	if otpOn {
		if otpLogin == nil {
			otpLogin = &pb.Login{
				Type: "otp",
				ParamsJSON: maps.Map{
					"secret": gotp.RandomSecret(16),
				}.AsJSON(),
				IsOn:   true,
				UserId: userId,
			}
		} else {
			otpLogin.IsOn = true
		}
		_, err = rpcClient.LoginRPC().UpdateLogin(ctx, &pb.UpdateLoginRequest{Login: otpLogin})
		return err
	}
	_, err = rpcClient.LoginRPC().UpdateLogin(ctx, &pb.UpdateLoginRequest{Login: &pb.Login{
		Type:   "otp",
		IsOn:   false,
		UserId: userId,
	}})
	return err
}

func updateAdminOTPLogin(rpcClient *rpc.RPCClient, ctx context.Context, adminId int64, otpOn bool) error {
	loginResp, err := rpcClient.LoginRPC().FindEnabledLogin(ctx, &pb.FindEnabledLoginRequest{
		AdminId: adminId,
		Type:    "otp",
	})
	if err != nil {
		return err
	}
	var otpLogin = loginResp.Login
	if otpOn {
		if otpLogin == nil {
			otpLogin = &pb.Login{
				Type: "otp",
				ParamsJSON: maps.Map{
					"secret": gotp.RandomSecret(16),
				}.AsJSON(),
				IsOn:    true,
				AdminId: adminId,
			}
		} else {
			otpLogin.IsOn = true
		}
		_, err = rpcClient.LoginRPC().UpdateLogin(ctx, &pb.UpdateLoginRequest{Login: otpLogin})
		return err
	}
	_, err = rpcClient.LoginRPC().UpdateLogin(ctx, &pb.UpdateLoginRequest{Login: &pb.Login{
		Type:    "otp",
		IsOn:    false,
		AdminId: adminId,
	}})
	return err
}
