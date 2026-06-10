class API {
  constructor() {
    const loc = window.location;
    this.base = '/api';
    if (loc.port === '3000' || loc.port === '5173' || loc.port === '8080') {
      this.base = (loc.protocol + '//' + loc.hostname + ':8000/api');
    }
    this.token = localStorage.getItem('access_token');
    this.refreshToken = localStorage.getItem('refresh_token');
    this.refreshing = false;
    this.queue = [];
  }

  setTokens(access, refresh) {
    this.token = access;
    this.refreshToken = refresh;
    localStorage.setItem('access_token', access);
    if (refresh) localStorage.setItem('refresh_token', refresh);
  }

  clearTokens() {
    this.token = null;
    this.refreshToken = null;
    localStorage.removeItem('access_token');
    localStorage.removeItem('refresh_token');
  }

  getHeaders(isMultipart = false) {
    const headers = {};
    if (!isMultipart) {
      headers['Content-Type'] = 'application/json';
    }
    if (this.token) {
      headers['Authorization'] = `Bearer ${this.token}`;
    }
    return headers;
  }

  async request(method, path, data = null, isMultipart = false) {
    const url = `${this.base}${path}`;
    const options = {
      method,
      headers: this.getHeaders(isMultipart),
    };
    if (data) {
      options.body = isMultipart ? data : JSON.stringify(data);
    }

    try {
      let response = await fetch(url, options);

      if (response.status === 401 && this.refreshToken) {
        const refreshed = await this._tryRefresh();
        if (refreshed) {
          options.headers = this.getHeaders(isMultipart);
          response = await fetch(url, options);
        } else {
          this.clearTokens();
          if (!path.includes('/auth/') && !path.includes('/token/')) {
            window.location.href = '/login.html';
          }
          throw new Error('Session expired');
        }
      }

      const contentType = response.headers.get('content-type');
      if (contentType && contentType.includes('application/json')) {
        const json = await response.json();
        if (!response.ok) {
          const errorMsg = json.error || json.detail || json.message || 'Request failed';
          throw new Error(typeof errorMsg === 'string' ? errorMsg : JSON.stringify(errorMsg));
        }
        return json;
      }

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      return { message: 'Success' };
    } catch (err) {
      if (err.name === 'TypeError' && err.message === 'Failed to fetch') {
        throw new Error('Network error. Please check your connection.');
      }
      throw err;
    }
  }

  async _tryRefresh() {
    if (this.refreshing) {
      return new Promise((resolve) => {
        this.queue.push(resolve);
      });
    }

    this.refreshing = true;
    try {
      const response = await fetch(`${this.base}/token/refresh/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refresh: this.refreshToken }),
      });
      if (response.ok) {
        const data = await response.json();
        this.setTokens(data.access, data.refresh || this.refreshToken);
        this.refreshing = false;
        this.queue.forEach(r => r(true));
        this.queue = [];
        return true;
      }
      this.refreshing = false;
      this.queue.forEach(r => r(false));
      this.queue = [];
      return false;
    } catch {
      this.refreshing = false;
      this.queue.forEach(r => r(false));
      this.queue = [];
      return false;
    }
  }

  // Auth
  async requestOTP(emailOrPhone) {
    const data = emailOrPhone.includes('@') ? { email: emailOrPhone } : { phone: emailOrPhone };
    return this.request('POST', '/auth/request-otp/', data);
  }

  async verifyOTP(emailOrPhone, otp) {
    const data = emailOrPhone.includes('@') ? { email: emailOrPhone, otp } : { phone: emailOrPhone, otp };
    const result = await this.request('POST', '/auth/verify-otp/', data);
    if (result.access && result.refresh) {
      this.setTokens(result.access, result.refresh);
    }
    return result;
  }

  async register(username, email, password) {
    const result = await this.request('POST', '/auth/register/', { username, email, password });
    if (result.access && result.refresh) {
      this.setTokens(result.access, result.refresh);
    }
    return result;
  }

  async passwordLogin(identifier, password) {
    const result = await this.request('POST', '/auth/login/', { identifier, password });
    if (result.access && result.refresh) {
      this.setTokens(result.access, result.refresh);
    }
    return result;
  }

  async forgotPassword(email) {
    return this.request('POST', '/auth/forgot-password/', { email });
  }

  async resetPassword(email, otp, newPassword) {
    return this.request('POST', '/auth/reset-password/', { email, otp, new_password: newPassword });
  }

  async changePassword(oldPassword, newPassword) {
    return this.request('POST', '/auth/change-password/', { old_password: oldPassword, new_password: newPassword });
  }

  async logout() {
    const result = await this.request('POST', '/auth/logout/', { refresh: this.refreshToken });
    this.clearTokens();
    return result;
  }

  // Profile
  async getMyProfile() {
    return this.request('GET', '/profiles/me/');
  }

  async getUserProfile(username) {
    return this.request('GET', `/profiles/${username}/`);
  }

  async updateProfile(formData) {
    return this.request('PATCH', '/profiles/me/update/', formData, true);
  }

  async getUserPosts(username, page = 1) {
    return this.request('GET', `/profiles/${username}/posts/?page=${page}`);
  }

  // Social
  async followUser(username) {
    return this.request('POST', `/follow/${username}/`);
  }

  async unfollowUser(username) {
    return this.request('DELETE', `/unfollow/${username}/`);
  }

  async getFollowers(username) {
    return this.request('GET', `/${username}/followers/`);
  }

  async getFollowing(username) {
    return this.request('GET', `/${username}/following/`);
  }

  async blockUser(username) {
    return this.request('POST', `/block/${username}/`);
  }

  async unblockUser(username) {
    return this.request('DELETE', `/unblock/${username}/`);
  }

  // Feed
  async getFeed(cursor = null) {
    const params = cursor ? `?cursor=${cursor}` : '';
    return this.request('GET', `/feed/${params}`);
  }

  async getExploreFeed() {
    return this.request('GET', '/posts/explore/');
  }

  async getPost(postId) {
    return this.request('GET', `/posts/detail/${postId}/`);
  }

  async createPost(formData) {
    return this.request('POST', '/posts/', formData, true);
  }

  async deletePost(postId) {
    return this.request('DELETE', `/posts/${postId}/`);
  }

  async updatePost(postId, caption) {
    return this.request('PATCH', `/posts/${postId}/update/`, { caption });
  }

  async likePost(postId) {
    return this.request('POST', `/posts/${postId}/like/`);
  }

  async unlikePost(postId) {
    return this.request('DELETE', `/posts/${postId}/unlike/`);
  }

  async savePost(postId) {
    return this.request('POST', `/posts/${postId}/save/`);
  }

  async unsavePost(postId) {
    return this.request('DELETE', `/posts/${postId}/unsave/`);
  }

  async getComments(postId) {
    return this.request('GET', `/posts/${postId}/comments/`);
  }

  async createComment(postId, text, parentId = null) {
    return this.request('POST', `/posts/${postId}/comments/create/`, { text, parent: parentId });
  }

  async deleteComment(commentId) {
    return this.request('DELETE', `/comments/${commentId}/`);
  }

  async likeComment(commentId) {
    return this.request('POST', `/comments/${commentId}/like/`);
  }

  async unlikeComment(commentId) {
    return this.request('DELETE', `/comments/${commentId}/unlike/`);
  }

  // Stories
  async getStoriesFeed() {
    return this.request('GET', '/stories/feed/');
  }

  async getMyStories() {
    return this.request('GET', '/stories/mine/');
  }

  async createStory(formData) {
    return this.request('POST', '/stories/', formData, true);
  }

  async deleteStory(storyId) {
    return this.request('DELETE', `/stories/${storyId}/`);
  }

  async getStoryViewers(storyId) {
    return this.request('GET', `/stories/${storyId}/viewers/`);
  }

  async viewStory(storyId) {
    return this.request('POST', `/stories/${storyId}/view/`);
  }

  async replyToStory(storyId, text) {
    return this.request('POST', `/stories/${storyId}/reply/`, { text });
  }

  async likeStory(storyId) {
    return this.request('POST', `/stories/${storyId}/like/`);
  }

  async unlikeStory(storyId) {
    return this.request('DELETE', `/stories/${storyId}/unlike/`);
  }

  // Messages
  async getConversations() {
    return this.request('GET', '/conversations/');
  }

  async createConversation(username) {
    return this.request('POST', '/conversations/create/', { username });
  }

  async createGroupConversation(usernames, groupName) {
    return this.request('POST', '/conversations/group/', { usernames, group_name: groupName });
  }

  async getMessages(convId) {
    return this.request('GET', `/conversations/${convId}/messages/`);
  }

  async sendMessage(convId, formData) {
    return this.request('POST', `/conversations/${convId}/messages/send/`, formData, true);
  }

  async markSeen(convId) {
    return this.request('POST', `/conversations/${convId}/seen/`);
  }

  // Search
  async searchUsers(query) {
    return this.request('GET', `/search/users/?q=${encodeURIComponent(query)}`);
  }

  async searchPosts(query) {
    return this.request('GET', `/search/posts/?q=${encodeURIComponent(query)}`);
  }

  async searchHashtags(query) {
    return this.request('GET', `/search/hashtags/?q=${encodeURIComponent(query)}`);
  }

  // Notifications
  async getNotifications(unreadOnly = false) {
    const params = unreadOnly ? '?unread=true' : '';
    return this.request('GET', `/notifications/${params}`);
  }

  async getUnreadNotificationCount() {
    return this.request('GET', '/notifications/unread-count/');
  }

  async readAllNotifications() {
    return this.request('POST', '/notifications/read-all/');
  }

  // Saved
  async getSavedPosts() {
    return this.request('GET', '/saved/');
  }

  // Highlights
  async getUserHighlights(username) {
    return this.request('GET', `/highlights/${username}/`);
  }

  async createHighlight(formData) {
    return this.request('POST', '/highlights/create/', formData, true);
  }

  async deleteHighlight(highlightId) {
    return this.request('DELETE', `/highlights/${highlightId}/delete/`);
  }

  async addStoryToHighlight(highlightId, storyId) {
    return this.request('POST', `/highlights/${highlightId}/add-story/`, { story_id: storyId });
  }

  // Online Status
  async getOnlineStatus(username) {
    return this.request('GET', `/online/${username}/`);
  }

  // Suggested
  async getSuggestedUsers() {
    return this.request('GET', '/suggested-users/');
  }
}

window.api = new API();
