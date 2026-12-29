// 节点硬件与系统信息
Vue.component("node-inspect-info", {
	props: ["v-info"],
	template: `<table class="ui table definition selectable" v-if="vInfo != null">
		<tr>
			<td class="title">CPU</td>
			<td>{{vInfo.cpu}}</td>
		</tr>
		<tr>
			<td>内存</td>
			<td>{{vInfo.memory}}</td>
		</tr>
		<tr>
			<td>硬盘</td>
			<td>{{vInfo.disks}}</td>
		</tr>
		<tr>
			<td>系统</td>
			<td>
				{{vInfo.os}}<span v-if="!vInfo.isDebian" class="red"> 推荐使用Debian系统</span>
			</td>
		</tr>
		<tr>
			<td>网络</td>
			<td>{{vInfo.network}}</td>
		</tr>
		<tr>
			<td>TCP拥塞算法</td>
			<td>{{vInfo.tcpCongestion}}</td>
		</tr>
		<tr>
			<td>时间</td>
			<td>
				{{vInfo.time}}<span v-if="vInfo.timeStatus.length > 0" :class="{red: vInfo.timeStatusRed}"> ({{vInfo.timeStatus}})</span>
			</td>
		</tr>
	</table>`
})
