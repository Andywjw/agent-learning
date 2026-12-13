from flask import Flask, render_template, request, jsonify
from flask_cors import CORS
from langgraph_agent import chat
import os

app = Flask(__name__)
CORS(app)


@app.route('/')
def index():
    return render_template('index.html')


@app.route('/chat', methods=['POST'])
def chat_endpoint():
    try:
        data = request.json
        user_input = data.get('message', '')
        user_id = data.get('user_id', 'default_user')

        if not user_input:
            return jsonify({'error': 'Message is required'}), 400

        response = chat(user_input, user_id)

        return jsonify({
            'response': response,
            'user_id': user_id
        })

    except Exception as e:
        return jsonify({'error': str(e)}), 500


@app.route('/health', methods=['GET'])
def health():
    return jsonify({'status': 'ok'})


if __name__ == '__main__':
    port = int(os.environ.get('PORT', 5012))
    # Disable reloader to avoid Qdrant lock conflicts
    app.run(host='0.0.0.0', port=port, debug=True, use_reloader=False)
