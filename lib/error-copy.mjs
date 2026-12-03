const messages = {
  "Only a host can control this exchange.": ["Turn on host mode to manage the exchange.", "请先开启主持人模式，再管理活动。"],
  "Invalid host choice.": ["Please choose whether you want to host.", "请选择是否开启主持人模式。"],
  "Please paste your personal link for this site.": ["Paste your personal link for this site.", "请粘贴本活动的个人专属链接。"],
  "Open your personal link to view or change your entry.": ["Open your personal link to view your wishlist or take your turn.", "请打开自己的专属链接，查看清单或进行抽签。"],
  "Finish your draw before reopening your result.": ["Finish your draw before reopening your result.", "先完成自己的抽签，再查看已保存的结果。"],
  "Copy your personal link from the address bar.": ["Copy your personal link from the address bar.", "请从浏览器地址栏复制自己的专属链接。"],
  "At least two people are needed in each exchange.": ["You’ll need at least two people to swap gifts.", "至少要有两个人才能交换礼物。"],
  "The guest list is already locked for this exchange.": ["The draw has started, so the names can’t be changed.", "已经开始抽签了，这一场不能再改名单。"],
  "Please enter a valid name.": ["Check the name and try again.", "检查一下名字，别留空或带换行。"],
  "Please enter a name between 1 and 40 characters.": ["Use between 1 and 40 characters for the name.", "名字填 1 到 40 个字就好。"],
  "Guest not found. Please refresh.": ["That name is no longer on the list. Refresh and try again.", "名单里找不到这个人，刷新页面看看。"],
  "Guest not found.": ["That name is no longer on the list.", "这个名字已经不在名单里了。"],
  "Add at least two guests before starting.": ["Add at least two people before you start.", "先加上至少两个人，再开始抽签。"],
  "Please remove duplicate names before starting.": ["Some names appear twice. Fix those before you start.", "名单里有重名，先改好再开始。"],
  "Please enter a wishlist of up to 500 characters without hidden control characters.": ["Keep your wishlist within 500 characters and remove hidden control characters.", "愿望清单最多 500 字，请移除隐藏的控制字符。"],
  "Please shorten your wishlist formatting and try again.": ["There’s too much formatting. Simplify your wishlist and try again.", "愿望清单的格式内容太多，请简化后再试。"],
  "This exchange is not ready for a draw.": ["You can’t draw just yet. Check that the exchange is ready.", "现在还不能抽签，请先确认活动进度。"],
  "Please select a guest who has not finished yet.": ["Choose someone who hasn’t drawn yet.", "选一个还没抽过签的人吧。"],
  "Finish the current turn before starting another.": ["Let this person finish before the next turn.", "先让这一位完成，再轮到下一位。"],
  "Your draw could not be recovered. Please contact the host.": ["We couldn’t find your match. Ask the host for help.", "暂时找不到你的抽签结果，请找主办人帮忙。"],
  "There is no matching turn to finish.": ["This turn has changed. Refresh and try again.", "这一步没对上，请刷新页面后再试。"],
  "Finish this exchange before starting a new one.": ["Wait until everyone’s finished before starting again.", "等大家都抽完，才能再开一场。"],
  "Unknown action.": ["That didn’t work. Refresh and try again.", "这一步没成功，请刷新页面后再试。"],
  "Exchange unavailable.": ["The exchange isn’t available right now. Try again in a moment.", "暂时打不开活动，请稍后再试。"],
  "The exchange is not ready yet. Please contact the host.": ["Things aren’t ready just yet. Ask the host to take a look.", "活动还没准备好，请找主办人看看。"],
  "We couldn't load the exchange. Please try again in a moment.": ["The exchange didn’t load. Try again in a moment.", "活动暂时打不开，等一下再试。"],
  "Method not allowed.": ["That didn’t work. Go back to the exchange page and try again.", "这一步暂时做不了，请回到活动页面再试。"],
  "Please open the exchange page to continue.": ["Go back to the exchange page to carry on.", "请回到活动页面再继续。"],
  "Invalid request.": ["That didn’t work. Refresh and try again.", "这一步没成功，请刷新页面后再试。"],
  "Request too large.": ["That’s a bit too much text. Shorten it and try again.", "这次提交的内容太长了，缩短一点再试。"],
  "The exchange changed in another window. Your page has been updated; please try again.": ["Someone just updated the exchange in another window. You’re up to date now — please try again.", "另一个窗口刚刚更新了活动。这里已经同步好了，再试一次就行。"],
  "Unable to continue.": ["We couldn’t do that just now. Please try again.", "暂时没法继续，请再试一次。"],
  "Another turn just updated the exchange. Please try again.": ["Someone just finished a step. Please try again.", "刚刚有人完成了操作，请再试一次。"],
  "We couldn't save your turn. Your existing draw is safe. Please try again.": ["That step didn’t save. Your previous draw is still there — please try again.", "这一步没存上，原来的抽签结果还在，请再试一次。"],
  "Connection interrupted. Please retry.": ["Couldn’t connect. Please try again.", "连接不上了，请再试一次。"],
  "Failed to fetch": ["Couldn’t connect. Please try again.", "连接不上了，请再试一次。"],
  "Load failed": ["Couldn’t connect. Please try again.", "连接不上了，请再试一次。"],
  "NetworkError when attempting to fetch resource.": ["Couldn’t connect. Please try again.", "连接不上了，请再试一次。"],
  "Please try again.": ["That didn’t work. Give it another try.", "没成功，再试一次吧。"],
  "Fullscreen is unavailable in this browser.": ["This browser doesn’t support fullscreen. You can keep playing here.", "这个浏览器用不了全屏，直接在这里玩也可以。"],
};

export function errorCopy(message, zh) {
  const duplicate = /^(.*) is already on the list\.$/u.exec(message);
  if (duplicate) return zh ? `${duplicate[1]} 已经在名单里了，不用再加一次。` : message;
  if (Object.hasOwn(messages, message)) return messages[message][zh ? 1 : 0];
  return zh ? '出了点问题，请再试一次。' : 'Something went wrong. Please try again.';
}
